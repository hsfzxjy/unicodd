use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use super::{digest, mirror, normalize, Archive, EngineError, Form, Mirror, Profile, Report};
use crate::recovery::{
    archive::accepted_ingestion, bad_input, invalid, option, Context, Dataset, Evidence, Handoff,
    Operation, TextTransfer, Transition, VERSION,
};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(in crate::recovery) struct IndexExercise {
    version: u32,
    records: Vec<FrozenRecord>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct FrozenRecord {
    id: String,
    handle: String,
    legacy_key: String,
    modern_draft: String,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(in crate::recovery) struct IndexWork {
    ingestion_digest: String,
    keys: BTreeMap<String, String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Reader {
    Legacy,
    Modern,
}

fn labels<'a>(archive: &'a Archive, data: &'a Dataset) -> impl Iterator<Item = (&'a str, &'a str)> {
    archive
        .sources
        .iter()
        .zip(&data.registrations)
        .map(|(source, registration)| (source.archive_id.as_str(), registration.name.as_str()))
        .chain(
            archive
                .independent
                .iter()
                .map(|source| (source.id.as_str(), source.label.as_str())),
        )
}

fn valid_key(key: &str) -> bool {
    (1..=128).contains(&key.len())
}

fn posting(report: &mut Report, label: &str, key: &str, members: &[String]) {
    let member_fields = if members.is_empty() {
        vec!["Now empty"]
    } else {
        members.iter().map(String::as_str).collect()
    };
    let row = report.row(label, std::iter::once(key).chain(member_fields));
    super::super::inspect_non_ascii(row, key);
    row.transfer = Some(TextTransfer {
        label: "Use posting key".into(),
        text: key.into(),
    });
}

fn references(proof: &Mirror, report: &mut Report) {
    for record in &proof.records {
        let alias = record.handle.to_ascii_lowercase();
        report.row(
            "Direct reference",
            [
                &record.handle,
                &alias,
                &proof.legacy_references[&alias],
                &record.owner,
            ],
        );
    }
}

fn eligibility(profile: Profile, label: &str) -> &'static str {
    if profile.identifier(label) {
        "Native identifier eligible"
    } else {
        "Native identifier ineligible · opaque UTF-8 retained"
    }
}

fn report_proof(proof: &Mirror, report: &mut Report) {
    report.row(
        "Archive reconciliation",
        [
            format!("{} preserved references", proof.legacy_references.len()),
            format!("{} legacy postings", proof.legacy_search.len()),
            format!("{} modern postings", proof.modern_search.len()),
        ],
    );
    report.row("Search default", ["18.0.0", "15.1.0 retained"]);
    references(proof, report);
    for record in &proof.records {
        let row = report.row(
            &record.id,
            [&record.raw_label, &record.registration, &record.owner],
        );
        super::super::inspect_non_ascii(row, &record.raw_label);
        report.row(
            "Native identifier",
            [
                "15.1.0",
                eligibility(Profile::Legacy, &record.raw_label),
                "18.0.0",
                eligibility(Profile::Modern, &record.raw_label),
            ],
        );
        report.row("Original label SHA-256", [&record.id, &record.raw_digest]);
        report.row(
            "Verified source SHA-256",
            [&record.id, &record.source_digest],
        );
    }
    for source in &proof.ingestion.dispatch.release.outbox {
        report.row("Verified ACK SHA-256", [&source.id, &source.ack_digest]);
    }
    for (label, table) in [
        ("15.1.0 posting", &proof.legacy_search),
        ("18.0.0 posting", &proof.modern_search),
    ] {
        for (key, members) in table {
            posting(report, label, key, members);
        }
    }
}

impl IndexExercise {
    pub(in crate::recovery) fn validate(&self, data: &Dataset) -> Result<(), EngineError> {
        let archive = data
            .archive
            .as_ref()
            .ok_or_else(|| invalid("Index migration requires the canonical archive."))?;
        let originals: Vec<_> = labels(archive, data).collect();
        if self.version != VERSION
            || self.records.len() != 5
            || originals.len() != self.records.len()
        {
            return Err(invalid(
                "The migration needs the five frozen archive records.",
            ));
        }
        let mut changed = 0;
        for (record, (id, label)) in self.records.iter().zip(originals) {
            let legacy = Profile::Legacy.fold(label)?;
            let modern = Profile::Modern.fold(label)?;
            let draft = match id {
                "AR-4101" => legacy.clone(),
                "AR-EU-1842" => normalize(&modern, Form::NFC)?,
                _ => modern.clone(),
            };
            if record.id != id
                || record.handle != id.replace('-', "_")
                || record.legacy_key != legacy
                || record.modern_draft != draft
                || !valid_key(&draft)
            {
                return Err(invalid(
                    "Frozen references and interrupted keys must match the five verified sources.",
                ));
            }
            changed += usize::from(draft != modern);
        }
        if changed != 2 {
            return Err(invalid(
                "The interrupted modern index needs the two retained draft errors.",
            ));
        }
        Ok(())
    }

    fn initial_keys(&self) -> BTreeMap<String, String> {
        self.records
            .iter()
            .map(|record| (record.id.clone(), record.modern_draft.clone()))
            .collect()
    }

    fn valid_work(&self, work: &IndexWork, ingestion_digest: &str) -> bool {
        work.ingestion_digest == ingestion_digest
            && work.keys.len() == self.records.len()
            && self
                .records
                .iter()
                .all(|record| work.keys.get(&record.id).is_some_and(|key| valid_key(key)))
    }

    fn postings(
        &self,
        reader: Reader,
        keys: &BTreeMap<String, String>,
    ) -> BTreeMap<String, Vec<String>> {
        let mut groups = BTreeMap::<String, Vec<String>>::new();
        for record in &self.records {
            let key = match reader {
                Reader::Legacy => &record.legacy_key,
                Reader::Modern => &keys[&record.id],
            };
            groups
                .entry(key.clone())
                .or_default()
                .push(record.id.clone());
        }
        groups
    }

    fn view(
        &self,
        archive: &Archive,
        data: &Dataset,
        reader: Reader,
        keys: &BTreeMap<String, String>,
        report: &mut Report,
    ) {
        let (profile, status) = match reader {
            Reader::Legacy => (Profile::Legacy, "Frozen legacy postings"),
            Reader::Modern => (Profile::Modern, "Current modern candidate"),
        };
        report.row(
            status,
            [
                profile.name(),
                "Key policy · default full fold of the original label",
            ],
        );
        for (key, members) in self.postings(reader, keys) {
            posting(report, "Posting", &key, &members);
        }
        for (record, (_, label)) in self.records.iter().zip(labels(archive, data)) {
            let row = report.row(&record.id, [label, eligibility(profile, label)]);
            super::super::inspect_non_ascii(row, label);
            row.transfer = Some(TextTransfer {
                label: "Use record ID".into(),
                text: record.id.clone(),
            });
            report.row(
                "Direct reference",
                [
                    &record.handle,
                    &record.handle.to_ascii_lowercase(),
                    &record.id,
                ],
            );
        }
    }

    fn put(
        &self,
        mut work: IndexWork,
        id: &str,
        key: &str,
        report: &mut Report,
    ) -> Result<(), EngineError> {
        let Some(old) = work.keys.get(id) else {
            return Err(bad_input("Choose an exact record ID from this batch.", 0));
        };
        if !valid_key(key) {
            return Err(bad_input("Enter a posting key of 1–128 UTF-8 bytes.", 1));
        }
        if old == key {
            let groups = self.postings(Reader::Modern, &work.keys);
            posting(report, "Posting unchanged", key, &groups[key]);
            return Ok(());
        }
        let old = old.clone();
        work.keys.insert(id.into(), key.into());
        let groups = self.postings(Reader::Modern, &work.keys);
        posting(
            report,
            "Previous posting",
            &old,
            groups.get(&old).map_or(&[], Vec::as_slice),
        );
        posting(report, "Current posting", key, &groups[key]);
        report.context = Context {
            index_migration: Some(work),
            ..Context::default()
        };
        report.transition = Some(Transition::ReplaceAndInvalidate);
        Ok(())
    }

    pub(in crate::recovery) fn run(
        &self,
        data: &Dataset,
        command: Operation,
        args: &[&str],
        prior: Option<&Evidence>,
        staged: Option<&Handoff>,
        committed: Option<&Handoff>,
        report: &mut Report,
    ) -> Result<(), EngineError> {
        report.transition = Some(Transition::Unchanged);
        if let (Operation::Identifier, [version, label]) = (command, args) {
            return super::inspect(version, label, report);
        }
        let archive = data.archive.as_ref().expect("validated index archive");
        let ingestion = accepted_ingestion(archive, data, prior);
        let ingestion_digest = ingestion
            .map(|evidence| digest(&serde_json::to_vec(evidence).expect("serializable ingestion")));
        let stored = report.context.index_migration.as_ref();
        let mut work = ingestion_digest
            .as_deref()
            .zip(stored)
            .filter(|(scope, work)| self.valid_work(work, scope))
            .map(|(_, work)| work.clone());
        if let (Operation::IndexView, [reader]) = (command, args) {
            self.view(
                archive,
                data,
                option(reader, 0, "legacy or modern")?,
                &work
                    .as_ref()
                    .map_or_else(|| self.initial_keys(), |work| work.keys.clone()),
                report,
            );
            return Ok(());
        }
        if !matches!(
            (command, args),
            (Operation::IndexPut, [_, _]) | (Operation::IndexVerify | Operation::ReviewIndex, [])
        ) {
            return Err(invalid(
                "This operation is unavailable for the index migration.",
            ));
        }
        report.check("ingestion-required", ingestion.is_some());
        let (Some(ingestion), Some(ingestion_digest)) = (ingestion, ingestion_digest) else {
            if matches!(command, Operation::ReviewIndex) {
                report.context = Context::default();
            }
            return Ok(());
        };
        if let (Operation::IndexPut, [id, key]) = (command, args) {
            let work = work.unwrap_or_else(|| IndexWork {
                ingestion_digest,
                keys: self.initial_keys(),
            });
            return self.put(work, id, key, report);
        }
        let mut archive_checks = Report::new(Context::default(), Operation::Mirror);
        let proof = mirror(
            archive,
            ingestion,
            ["opaque", "id", "18.0"],
            None,
            &mut archive_checks,
        )?;
        report.check("original-bytes", proof.is_some());
        let Some(proof) = proof else {
            return Ok(());
        };
        let initial = self.initial_keys();
        let frozen = self.postings(Reader::Legacy, &initial);
        let roster: BTreeMap<_, _> = self
            .records
            .iter()
            .map(|record| (record.handle.to_ascii_lowercase(), record.id.clone()))
            .collect();
        report.check(
            "legacy-queryable",
            frozen == proof.legacy_search && roster == proof.legacy_references,
        );
        let reviewing = matches!(command, Operation::ReviewIndex);
        let keys = work.as_ref().map_or(&initial, |work| &work.keys);
        let matches = |handoff| matches!(data.prior_evidence(handoff), Some(Evidence::Mirror { evidence }) if *evidence == proof);
        if reviewing {
            report.context = Context {
                index_migration: work.take(),
                ..Context::default()
            };
            let recorded = committed.or(staged);
            if recorded.is_none() {
                return Ok(());
            }
            let current = committed.is_some()
                || report.context.index_migration.as_ref().is_some_and(|work| {
                    self.postings(Reader::Modern, &work.keys) == proof.modern_search
                });
            report.check("recorded-proof", current && matches(recorded));
            if report.solved {
                report_proof(&proof, report);
                report.handoff = recorded.cloned();
            }
        } else {
            for record in &proof.records {
                let actual = &keys[&record.id];
                if *actual != record.search_modern {
                    let row = report.row("Unexpected association", [&record.id, actual]);
                    super::super::inspect_non_ascii(row, actual);
                    let row =
                        report.row("Missing association", [&record.id, &record.search_modern]);
                    super::super::inspect_non_ascii(row, &record.search_modern);
                }
            }
            report.check(
                "stable-index",
                self.postings(Reader::Modern, keys) == proof.modern_search,
            );
            if committed.is_some() {
                report.check("recorded-proof", matches(committed));
            }
            references(&proof, report);
            if report.solved {
                report.row(
                    "Archive reconciliation",
                    [format!(
                        "{} preserved references · {} legacy postings · {} modern postings",
                        roster.len(),
                        frozen.len(),
                        proof.modern_search.len()
                    )],
                );
                report.handoff = Some(data.handoff(Evidence::Mirror { evidence: proof }));
                report.transition = Some(Transition::ReplaceWorkspace);
            }
        }
        Ok(())
    }
}
