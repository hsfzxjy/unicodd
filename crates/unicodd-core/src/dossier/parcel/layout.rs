use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use super::{
    asset_member, extraction, paths, portable_component, probe, publication, restores,
    show_archive, show_assets, targets, Archive, Asset, CardManifest, Command, Dataset, Manifest,
    Mapping, Member, MemberType, Profile, Receipt, Report, Restored, Transform, TARGETS,
};
use crate::{
    dossier::{digest, digest_json, BundleReview, PublicationReview, SELECTION_VERSION, VERSION},
    recovery::Transition,
    EngineError, ErrorCode,
};

const CARD: &str = "start.json";
const CARD_ID: &str = "client-start";
const FILES: usize = 8;
pub(in crate::dossier) const LAYOUT_CHECKS: &[&str] = &[
    "publication",
    "candidate",
    "archive",
    "portable-paths",
    "bindings",
    "disclosure",
    "client-entry",
];

type Tree = BTreeMap<Vec<String>, Restored>;
type Inventory<'a> = BTreeMap<&'a str, &'a Asset>;

struct Desk {
    record: &'static str,
    body: &'static str,
    body_leaf: &'static str,
    sample: &'static str,
    sample_leaf: &'static str,
}

const DESKS: [Desk; 2] = [
    Desk {
        record: "FR-201",
        body: "pub-01",
        body_leaf: "Été.txt",
        sample: "pub-03",
        sample_leaf: "Report.txt",
    },
    Desk {
        record: "FR-202",
        body: "pub-02",
        body_leaf: "E\u{301}te\u{301}.txt",
        sample: "pub-04",
        sample_leaf: "report.txt",
    },
];

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(in crate::dossier) struct Placement {
    file: String,
    path: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(in crate::dossier) struct LayoutExercise {
    version: u32,
    placements: Vec<Placement>,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Entry {
    record: String,
    entry: String,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct EntryCard {
    schema: u32,
    readers: Vec<Entry>,
}

fn split_path(path: &str) -> (&str, &str) {
    path.rsplit_once('/').unwrap_or(("", path))
}

fn join_path(parent: &str, leaf: &str) -> String {
    if parent.is_empty() {
        leaf.into()
    } else {
        format!("{parent}/{leaf}")
    }
}

fn confined(path: &str) -> Result<(), &'static str> {
    if path.contains('\\') || path.chars().any(char::is_control) {
        return Err("Use forward slashes between path components and avoid control characters.");
    }
    if path
        .split('/')
        .next()
        .unwrap_or("")
        .eq_ignore_ascii_case(CARD)
    {
        return Err("start.json is reserved at package root.");
    }
    paths::resolve(Profile::Posix, path, Transform::Raw)
        .issue
        .map_or(Ok(()), Err)
}

fn valid_table(placements: &[Placement]) -> bool {
    placements.len() == FILES
        && placements
            .iter()
            .enumerate()
            .all(|(i, row)| row.file == format!("pub-{:02}", i + 1) && confined(&row.path).is_ok())
}

fn path_for<'a>(placements: &'a [Placement], file: &str) -> &'a str {
    &placements
        .iter()
        .find(|row| row.file == file)
        .expect("complete validated placement table")
        .path
}

fn portable(file: &str, path: &str) -> bool {
    let (parent, leaf) = split_path(path);
    (parent.is_empty() || parent.split('/').all(portable_component))
        && (portable_component(leaf)
            || DESKS
                .iter()
                .any(|desk| desk.body == file && desk.body_leaf == leaf))
}

fn find_file<'a>(tree: &'a Tree, profile: Profile, path: &str) -> Option<&'a Restored> {
    let resolved = paths::resolve(profile, path, Transform::Raw);
    resolved
        .issue
        .is_none()
        .then(|| tree.get(&resolved.key))
        .flatten()
}

impl LayoutExercise {
    pub(in crate::dossier) fn run(
        &self,
        dataset: &Dataset,
        command: Command,
        args: &[String],
        prior: Option<&Receipt>,
        snapshot: &str,
        report: &mut Report,
    ) -> Result<(), EngineError> {
        let invalid = |message| EngineError::new(ErrorCode::InvalidProgram, message);
        if self.version != VERSION
            || !valid_table(&self.placements)
            || dataset.publication.is_none()
            || dataset.parcel.is_none()
        {
            return Err(invalid(
                "The starter layout must have eight confined paths for the public inventory.",
            ));
        }
        let policy = dataset.publication.as_ref().expect("validated");
        match command {
            Command::Targets => {
                targets(report);
                return Ok(());
            }
            Command::ProbePath => {
                probe(report, args);
                return Ok(());
            }
            Command::Assets
            | Command::Layout
            | Command::Place
            | Command::ReviewLayout
            | Command::Roundtrip => {}
            _ => {
                return Err(invalid(
                    "This operation is outside the parcel layout exercise.",
                ))
            }
        }
        let Some((receipt, view)) = publication::approved(dataset, policy, prior, snapshot)? else {
            report.reject(
                "publication",
                "Read the approved publication before opening the delivery inventory.",
            );
            return Ok(());
        };
        let Some(PublicationReview::Patched {
            digest: approval, ..
        }) = &receipt.publication
        else {
            report.reject(
                "publication",
                "This parcel requires the filed source patches and publication seal.",
            );
            return Ok(());
        };
        debug_assert_eq!(receipt.version, SELECTION_VERSION);
        let inventory: Inventory<'_> = view
            .assets
            .iter()
            .map(|asset| (asset.id.as_str(), asset))
            .collect();
        if inventory.len() != FILES
            || self
                .placements
                .iter()
                .any(|row| !inventory.contains_key(row.file.as_str()))
            || !DESKS.iter().all(|desk| {
                [(desk.body, desk.body_leaf), (desk.sample, desk.sample_leaf)]
                    .into_iter()
                    .all(|(id, leaf)| {
                        inventory[id].record == desk.record && inventory[id].name == leaf
                    })
            })
        {
            return Err(invalid(
                "The approved files differ from the two client desk inventories.",
            ));
        }
        if command == Command::Assets {
            show_assets(report, &view, &args[0]);
            return Ok(());
        }
        let placements = match (&report.placements, report.placement_publication.as_deref()) {
            (None, None) => self.placements.clone(),
            (Some(rows), Some(seal)) if seal == approval && valid_table(rows) => rows.clone(),
            _ => {
                report.reject(
                    "candidate",
                    "The stored placements do not match this publication or the path bounds.",
                );
                if command == Command::ReviewLayout {
                    report.placements = None;
                    report.placement_publication = None;
                }
                return Ok(());
            }
        };
        match command {
            Command::Place => place(report, args, placements, approval),
            Command::ReviewLayout => {}
            Command::Layout => {
                let (archive, card) = assemble(&inventory, &placements, approval);
                describe_layout(report, &archive, &card);
            }
            Command::Roundtrip => roundtrip(report, policy, &inventory, placements, receipt),
            _ => unreachable!("layout command validated"),
        }
        Ok(())
    }
}

fn place(report: &mut Report, args: &[String], mut placements: Vec<Placement>, approval: &str) {
    let item = args[0].as_str();
    let path = args[1].as_str();
    let mut changed = false;
    if let Some(desk) = DESKS.iter().find(|desk| desk.record == item) {
        if path.is_empty() {
            report.reject(
                "candidate",
                "Give a relative directory or . for the package root.",
            );
            return;
        }
        let parent = if path == "." { "" } else { path };
        for row in placements
            .iter_mut()
            .filter(|row| row.file == desk.body || row.file == desk.sample)
        {
            let next = join_path(parent, split_path(&row.path).1);
            if let Err(issue) = confined(&next) {
                report.reject("candidate", issue);
                return;
            }
            changed |= row.path != next;
            row.path = next;
        }
    } else if let Some(row) = placements.iter_mut().find(|row| row.file == item) {
        if let Err(issue) = confined(path) {
            report.reject("candidate", issue);
            return;
        }
        changed = row.path != path;
        row.path = path.into();
    } else {
        report.reject(
            "candidate",
            "Choose FR-201, FR-202 or an approved public file ID.",
        );
        return;
    }
    report.row(
        if changed {
            "Placement staged"
        } else {
            "Placement unchanged"
        },
        [item.into(), path.into()],
    );
    if changed {
        report.placements = Some(placements);
        report.placement_publication = Some(approval.into());
        report.transition = Some(Transition::ReplaceAndInvalidate);
    }
}

fn assemble(
    inventory: &Inventory<'_>,
    placements: &[Placement],
    approval: &str,
) -> (Archive, String) {
    let mut members = Vec::with_capacity(FILES + 1);
    let mut files = Vec::with_capacity(FILES);
    for row in placements {
        let asset = inventory[row.file.as_str()];
        members.push(asset_member(row.file.clone(), row.path.clone(), asset));
        files.push(Mapping::new(asset, row.path.clone()));
    }
    let payload = serde_json::to_string(&EntryCard {
        schema: 1,
        readers: DESKS
            .iter()
            .map(|desk| Entry {
                record: desk.record.into(),
                entry: path_for(placements, desk.body).into(),
            })
            .collect(),
    })
    .expect("typed entry card serializes");
    members.push(Member {
        id: CARD_ID.into(),
        path: CARD.into(),
        kind: MemberType::File,
        size: payload.len() as u64,
        payload: payload.clone(),
        binding: None,
    });
    (
        Archive {
            manifest: Manifest {
                version: 2,
                publication: approval.into(),
                files,
                entry_card: Some(CardManifest {
                    path: CARD.into(),
                    digest: digest(payload.as_bytes()),
                }),
            },
            members,
        },
        payload,
    )
}

fn show_issues(report: &mut Report, profile: Profile, extraction: &extraction::Extraction) {
    if let Some(issue) = extraction.budget_issue {
        report.row(
            profile.name(),
            [
                issue.into(),
                "Count the entry card in the regular files and payload bytes.".into(),
            ],
        );
    }
    for row in &extraction.rows {
        if let Some((issue, other)) = &row.issue {
            let mut fields = vec![row.id.clone(), (*issue).into()];
            if !other.is_empty() {
                fields.push(other.clone());
            }
            let details = &mut report.row(profile.name(), fields).details;
            details.push(row.path.clone());
            if let Some(trace) = &row.resolution {
                details.push(format!("Key {:?}", trace.key));
            }
        }
    }
}

fn describe_layout(report: &mut Report, archive: &Archive, card: &str) {
    let mut clear = true;
    for profile in TARGETS {
        let extraction = extraction::extract(profile, Transform::Raw, &archive.members);
        clear &= extraction.tree.is_some();
        show_issues(report, profile, &extraction);
    }
    if clear {
        report.row("Path comparison", ["All three namespaces accept the current paths. Verify both client lookups with roundtrip.".into()]);
    }
    for desk in &DESKS {
        report.row(
            desk.record,
            [format!(
                "{} · {} | {} · {} in the same folder",
                desk.body, desk.body_leaf, desk.sample, desk.sample_leaf
            )],
        );
    }
    for file in &archive.manifest.files {
        report
            .row(
                &file.source_file,
                [file.path.clone(), file.public_record.clone()],
            )
            .inspect
            .push(file.path.clone());
    }
    show_card(report, card, "Derived client entry card");
}

fn show_card(report: &mut Report, card: &str, label: &str) {
    let row = report.row(label, [CARD.into(), digest(card.as_bytes())]);
    row.serialized = Some(card.into());
    row.copy_label = Some("Copy client entry card");
}

fn read_clients(
    report: &mut Report,
    profile: Profile,
    tree: &Tree,
    inventory: &Inventory<'_>,
    expected_card: &str,
    manifest: &Manifest,
    placements: &[Placement],
) -> bool {
    let Some(placed) = find_file(tree, profile, CARD) else {
        report.row(
            "Client entry",
            [profile.name().into(), "Cannot open start.json.".into()],
        );
        return false;
    };
    let card_ok = placed.path == CARD
        && placed.id == CARD_ID
        && placed.binding.is_none()
        && placed.bytes == expected_card.as_bytes()
        && manifest
            .entry_card
            .as_ref()
            .is_some_and(|card| card.path == CARD && card.digest == placed.digest);
    let Ok(card) = serde_json::from_slice::<EntryCard>(&placed.bytes) else {
        report.row(
            "Client entry",
            [
                profile.name().into(),
                "start.json is not a valid UTF-8 client card.".into(),
            ],
        );
        return false;
    };
    let card_ok = card_ok && card.schema == 1 && card.readers.len() == DESKS.len();
    if !card_ok {
        report.row(
            "Client entry",
            [
                profile.name().into(),
                "start.json does not match its generated content or binding.".into(),
            ],
        );
    }
    let mut passed = card_ok;
    for (desk, entry) in DESKS.iter().zip(&card.readers) {
        let (parent, _) = split_path(&entry.entry);
        let sample = join_path(parent, desk.sample_leaf);
        let body_ok = entry.record == desk.record
            && entry.entry == path_for(placements, desk.body)
            && find_file(tree, profile, &entry.entry).is_some_and(|body| {
                body.path == entry.entry
                    && split_path(&body.path).1 == desk.body_leaf
                    && restores(body, inventory[desk.body])
            });
        let sample_ok = find_file(tree, profile, &sample).is_some_and(|placed| {
            placed.path == sample && restores(placed, inventory[desk.sample])
        });
        let label = if body_ok && sample_ok {
            "Client opened"
        } else {
            "Client entry"
        };
        report.row(
            label,
            [
                profile.name().into(),
                desk.record.into(),
                format!(
                    "{} · {} · {}",
                    desk.body,
                    if body_ok {
                        "opened"
                    } else {
                        "expected exact body"
                    },
                    desk.body_leaf
                ),
                format!(
                    "{} · {} · {}",
                    desk.sample,
                    if sample_ok {
                        "opened"
                    } else {
                        "expected exact sibling"
                    },
                    desk.sample_leaf
                ),
            ],
        );
        passed &= body_ok && sample_ok;
    }
    passed
}

fn readback(
    report: &mut Report,
    policy: &publication::Policy,
    archive: &Archive,
    expected_card: &str,
    inventory: &Inventory<'_>,
    placements: &[Placement],
    approval: &str,
) {
    let manifest = &archive.manifest;
    let mut archive_ok = manifest.version == 2;
    let mut binding_ok = manifest.publication == approval && manifest.files.len() == FILES;
    let mut portable_ok = true;
    let mut disclosure_ok = !publication::contains_protected_name(policy, expected_card);
    let mut clients_ok = true;
    for profile in TARGETS {
        let extracted = extraction::extract(profile, Transform::Raw, &archive.members);
        let Some(tree) = extracted.tree else {
            archive_ok = false;
            show_issues(report, profile, &extracted);
            continue;
        };
        binding_ok &= tree.len() == FILES + 1;
        let mut verified = 0;
        for row in placements {
            let expected = inventory[row.file.as_str()];
            let mut mappings = manifest
                .files
                .iter()
                .filter(|file| file.source_file == row.file);
            let matches = mappings.next().is_some_and(|file| {
                file.path == row.path
                    && find_file(&tree, profile, &file.path)
                        .is_some_and(|placed| file.matches(expected, placed))
            });
            if matches && mappings.next().is_none() {
                verified += 1;
            } else {
                binding_ok = false;
                report.row("Source binding", [profile.name().into(), row.file.clone(), "Restored asset, exact path or public payload differs from its approved source.".into()]);
            }
        }
        for item in tree.values() {
            if !portable(&item.id, &item.path) {
                portable_ok = false;
                report.row(
                    "Storage path",
                    [
                        profile.name().into(),
                        item.id.clone(),
                        "Use portable ASCII components or the exact approved body leaf.".into(),
                        item.path.clone(),
                    ],
                );
            }
            if publication::contains_protected_name(policy, &item.path) {
                disclosure_ok = false;
                report.row(
                    "Disclosure",
                    [
                        profile.name().into(),
                        item.id.clone(),
                        "Storage path contains a protected source association.".into(),
                    ],
                );
            }
        }
        if let Some(card) = find_file(&tree, profile, CARD) {
            let public_card = serde_json::from_slice::<EntryCard>(&card.bytes).is_ok_and(|card| {
                card.readers.iter().all(|entry| {
                    !publication::contains_protected_name(policy, &entry.record)
                        && !publication::contains_protected_name(policy, &entry.entry)
                })
            });
            if !public_card {
                disclosure_ok = false;
                report.row(
                    "Disclosure",
                    [
                        profile.name().into(),
                        CARD.into(),
                        "The entry card must contain only public reader and path data.".into(),
                    ],
                );
            }
        }
        clients_ok &= read_clients(
            report,
            profile,
            &tree,
            inventory,
            expected_card,
            manifest,
            placements,
        );
        report.row(
            profile.name(),
            [format!("{verified}/{FILES} source files read back")],
        );
    }
    report.check("archive", archive_ok);
    report.check("portable-paths", portable_ok);
    report.check("bindings", binding_ok);
    report.check("disclosure", disclosure_ok);
    report.check("client-entry", archive_ok && clients_ok);
}

fn roundtrip(
    report: &mut Report,
    policy: &publication::Policy,
    inventory: &Inventory<'_>,
    placements: Vec<Placement>,
    mut receipt: Receipt,
) {
    let Some(PublicationReview::Patched {
        digest: approval, ..
    }) = &receipt.publication
    else {
        unreachable!("typed publication checked by layout");
    };
    let (archive, card) = assemble(inventory, &placements, approval);
    let bytes = serde_json::to_string(&archive).expect("typed archive serializes");
    let decoded: Archive = serde_json::from_str(&bytes).expect("the encoded archive round-trips");
    readback(
        report,
        policy,
        &decoded,
        &card,
        inventory,
        &placements,
        approval,
    );
    if report.solved {
        let archive_digest = digest(bytes.as_bytes());
        let seal = digest_json(&(&archive_digest, &card, approval, &decoded.manifest.files));
        let results = std::mem::take(&mut report.rows);
        report.row(
            "Delivery verified",
            [
                "8 source bindings verified on 3 readers · 2 client entry points opened".into(),
                "9 regular members including start.json".into(),
                seal.clone(),
            ],
        );
        report.rows.extend(results);
        show_card(report, &card, "Verified client entry card");
        show_archive(report, &decoded.manifest, archive_digest, bytes);
        report.placements = Some(placements.clone());
        report.placement_publication = Some(approval.clone());
        report.transition = Some(Transition::ReplaceWorkspace);
        receipt.bundle = Some(BundleReview::Placed {
            placements,
            digest: seal,
        });
        report.handoff = Some(receipt);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture() -> (Dataset, Vec<Asset>, Vec<Placement>) {
        let dataset = serde_json::from_str(include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../public/content/dossier/summer-duty.json"
        )))
        .unwrap();
        let assets = [
            ("FR-201", "Été.txt", "First approved body"),
            ("FR-202", "E\u{301}te\u{301}.txt", "Second approved body"),
            ("FR-201", "Report.txt", "Same public sample"),
            ("FR-202", "report.txt", "Independent keyboard sample"),
            ("FR-203", "NUL.txt", "{}"),
            ("FR-204", "notes／draft.txt", "[]"),
            ("FR-203", "review.txt.", "Same public sample"),
            ("FR-204", "handoff.txt ", "Public handoff"),
        ]
        .into_iter()
        .enumerate()
        .map(|(index, (record, name, payload))| Asset {
            id: format!("pub-{:02}", index + 1),
            record: record.into(),
            name: name.into(),
            payload: payload.into(),
            digest: digest(payload.as_bytes()),
        })
        .collect::<Vec<_>>();
        let placements = assets
            .iter()
            .map(|asset| Placement {
                file: asset.id.clone(),
                path: match asset.record.as_str() {
                    "FR-201" => format!("one/{}", asset.name),
                    "FR-202" => format!("two/{}", asset.name),
                    _ => format!("inventory/{}", asset.id),
                },
            })
            .collect();
        (dataset, assets, placements)
    }

    fn inventory(assets: &[Asset]) -> Inventory<'_> {
        assets
            .iter()
            .map(|asset| (asset.id.as_str(), asset))
            .collect()
    }

    fn failures(
        dataset: &Dataset,
        archive: &Archive,
        card: &str,
        approved: &Inventory<'_>,
        placements: &[Placement],
    ) -> Vec<&'static str> {
        let mut report = Report {
            solved: true,
            checks: vec![],
            declared_checks: LAYOUT_CHECKS,
            rows: vec![],
            candidate: None,
            handoff: None,
            patches: None,
            patch_selection: None,
            placements: None,
            placement_publication: None,
            transition: None,
        };
        let bytes = serde_json::to_vec(archive).unwrap();
        let decoded = serde_json::from_slice(&bytes).unwrap();
        readback(
            &mut report,
            dataset.publication.as_ref().unwrap(),
            &decoded,
            card,
            approved,
            placements,
            "test approval",
        );
        report
            .checks
            .into_iter()
            .filter(|check| !check.passed)
            .map(|check| check.id)
            .collect()
    }

    #[test]
    fn each_tree_checks_source_identity_even_when_payloads_have_equal_bytes() {
        let (dataset, assets, placements) = fixture();
        let approved = inventory(&assets);
        let (mut archive, card) = assemble(&approved, &placements, "test approval");
        assert!(failures(&dataset, &archive, &card, &approved, &placements).is_empty());

        assert_eq!(archive.members[2].payload, archive.members[6].payload);
        let third = archive.members[2].binding.clone();
        archive.members[2].binding = archive.members[6].binding.clone();
        archive.members[6].binding = third;
        for profile in TARGETS {
            assert!(
                extraction::extract(profile, Transform::Raw, &archive.members)
                    .tree
                    .is_some()
            );
        }
        assert_eq!(
            failures(&dataset, &archive, &card, &approved, &placements),
            ["bindings", "client-entry"]
        );

        let (mut archive, card) = assemble(&approved, &placements, "test approval");
        archive.members[5].binding.as_mut().unwrap().file = "private-source".into();
        assert_eq!(
            failures(&dataset, &archive, &card, &approved, &placements),
            ["bindings"]
        );
    }

    #[test]
    fn independently_opens_the_card_and_rejects_missing_extra_and_forged_members() {
        let (dataset, assets, placements) = fixture();
        let approved = inventory(&assets);
        let (mut archive, card) = assemble(&approved, &placements, "test approval");
        archive.members.pop();
        assert_eq!(
            failures(&dataset, &archive, &card, &approved, &placements),
            ["bindings", "client-entry"]
        );

        let (mut archive, card) = assemble(&approved, &placements, "test approval");
        archive
            .members
            .push(asset_member("extra".into(), "extra.txt".into(), &assets[7]));
        assert_eq!(
            failures(&dataset, &archive, &card, &approved, &placements),
            ["bindings"]
        );
        archive.members.pop();
        archive.manifest.files[7].source_file = "pub-07".into();
        assert_eq!(
            failures(&dataset, &archive, &card, &approved, &placements),
            ["bindings"]
        );

        let (mut archive, card) = assemble(&approved, &placements, "test approval");
        let rewritten = card.replace("one/Été.txt", "two/E\u{301}te\u{301}.txt");
        let member = archive.members.last_mut().unwrap();
        member.payload = rewritten.clone();
        member.size = rewritten.len() as u64;
        archive.manifest.entry_card.as_mut().unwrap().digest = digest(rewritten.as_bytes());
        assert_eq!(
            failures(&dataset, &archive, &card, &approved, &placements),
            ["client-entry"]
        );

        let (mut archive, card) = assemble(&approved, &placements, "test approval");
        let rewritten = card.replace("one/Été.txt", r"one/\u00c9lise.txt");
        let member = archive.members.last_mut().unwrap();
        member.payload = rewritten.clone();
        member.size = rewritten.len() as u64;
        archive.manifest.entry_card.as_mut().unwrap().digest = digest(rewritten.as_bytes());
        assert_eq!(
            failures(&dataset, &archive, &card, &approved, &placements),
            ["disclosure", "client-entry"]
        );
    }

    #[test]
    fn archive_limits_count_both_the_card_member_and_its_utf8_payload() {
        let (dataset, mut assets, placements) = fixture();
        let (initial, card) = assemble(&inventory(&assets), &placements, "test approval");
        let other_sizes = initial
            .members
            .iter()
            .filter(|member| member.id != "pub-08")
            .map(|member| member.size)
            .sum::<u64>();
        let capacity = (extraction::MAX_BYTES - other_sizes) as usize;
        assets[7].payload = "x".repeat(capacity);
        assets[7].digest = digest(assets[7].payload.as_bytes());
        let (exact, _) = assemble(&inventory(&assets), &placements, "test approval");
        assert!(failures(&dataset, &exact, &card, &inventory(&assets), &placements).is_empty());

        assets[7].payload.push('x');
        assets[7].digest = digest(assets[7].payload.as_bytes());
        let (large, _) = assemble(&inventory(&assets), &placements, "test approval");
        assert_eq!(
            large
                .members
                .iter()
                .filter(|member| member.id != CARD_ID)
                .map(|member| member.size)
                .sum::<u64>(),
            extraction::MAX_BYTES - card.len() as u64 + 1
        );
        assert_eq!(
            failures(&dataset, &large, &card, &inventory(&assets), &placements),
            ["archive", "client-entry"]
        );

        let mut crowded = exact;
        for index in 0..extraction::MAX_ENTRIES - FILES {
            let mut member = asset_member(
                format!("extra-{index}"),
                format!("extra-{index}.txt"),
                &assets[4],
            );
            member.size = 0;
            member.payload.clear();
            crowded.members.push(member);
        }
        assert_eq!(crowded.members.len(), extraction::MAX_ENTRIES + 1);
        assert_eq!(
            failures(&dataset, &crowded, &card, &inventory(&assets), &placements),
            ["archive", "client-entry"]
        );
    }
}
