use super::*;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Fixture {
    #[serde(rename = "kind")]
    _kind: Kind,
    version: u32,
    incident: String,
    revision: String,
    cut: String,
    dispatch_held: bool,
    registrations: [Registration; 3],
    witnesses: [Witness; 3],
    notices: [Notice; 3],
    claims: [Claim; 2],
    approvals: [Approval; 2],
    control: Control,
}

#[derive(Deserialize)]
#[serde(rename_all = "kebab-case")]
enum Kind {
    DeskIncident,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Witness {
    id: WitnessId,
    input: String,
    registration: String,
}

#[derive(Clone, Copy, PartialEq, Eq, Deserialize)]
enum WitnessId {
    A,
    B,
    C,
}

impl WitnessId {
    fn label(self) -> &'static str {
        match self {
            Self::A => "A",
            Self::B => "B",
            Self::C => "C",
        }
    }
}

#[derive(Clone, PartialEq, Eq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Holder {
    registration: String,
    owner: String,
}

impl Holder {
    fn matches(&self, candidate: &Registration) -> bool {
        candidate.verified && self.registration == candidate.id && self.owner == candidate.owner
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Notice {
    id: String,
    body: String,
    intake: Option<Intake>,
}

#[derive(Clone, PartialEq, Eq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Intake {
    notice: String,
    body: String,
    holder: Holder,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Claim {
    issue: String,
    desk: Desk,
    bookmark: String,
    holder: Holder,
    approval: String,
    saved: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Control {
    bookmark: String,
    holder: Holder,
    saved: String,
}

#[derive(Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Desk {
    East,
    West,
}

impl Desk {
    fn label(self) -> &'static str {
        match self {
            Self::East => "east",
            Self::West => "west",
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Profile {
    Exact,
    Nfc,
    Nfd,
    Visual,
}

impl Profile {
    fn key(self, text: &str) -> Result<String, EngineError> {
        match self {
            Self::Exact => Ok(text.into()),
            Self::Nfc => normalize(text, Form::NFC),
            Self::Nfd => normalize(text, Form::NFD),
            Self::Visual => skeleton(text),
        }
    }

    fn label(self) -> &'static str {
        match self {
            Self::Exact => "exact",
            Self::Nfc => "nfc",
            Self::Nfd => "nfd",
            Self::Visual => "visual",
        }
    }
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Entry {
    Fresh,
    Saved,
}

#[derive(Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Location {
    Shared,
    Scoped,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Work {
    scope: Scope,
    directory: Directory,
}

#[derive(Clone, PartialEq, Eq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Scope {
    incident: String,
    revision: String,
    cut: String,
    profile: Profile,
    admitted: [Intake; 2],
    unresolved: String,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Directory {
    locations: [Location; 2],
    links: [String; 2],
    filed: bool,
}

fn directory_key(text: &str) -> Result<String, EngineError> {
    normalize(&case_fold(&normalize(text, Form::NFC)?)?, Form::NFC)
}

fn valid_bookmark(text: &str) -> bool {
    !text.is_empty()
        && text.len() <= 64
        && !text.contains('/')
        && !text.chars().any(char::is_control)
}

impl Fixture {
    pub(super) fn validate(&self) -> Result<(), EngineError> {
        if self.version != VERSION
            || ![&self.incident, &self.revision, &self.cut]
                .into_iter()
                .all(|value| identifier(value))
            || !distinct(self.registrations.iter().map(|record| record.id.as_str()))
            || !distinct(
                self.registrations
                    .iter()
                    .map(|record| record.owner.as_str()),
            )
            || self.registrations.iter().any(|record| {
                !record.verified
                    || !identifier(&record.id)
                    || !identifier(&record.owner)
                    || record.name.is_empty()
                    || record.name.len() > 64
            })
            || !distinct(self.witnesses.iter().map(|witness| witness.id.label()))
            || !distinct(
                self.witnesses
                    .iter()
                    .map(|witness| witness.registration.as_str()),
            )
            || !self.witnesses.iter().all(|witness| {
                self.registration(&witness.registration).is_some()
                    && !witness.input.is_empty()
                    && witness.input.len() <= 64
            })
            || !distinct(self.notices.iter().map(|notice| notice.id.as_str()))
            || !self.notices.iter().all(|notice| {
                identifier(&notice.id)
                    && !notice.body.is_empty()
                    && notice.body.len() <= 256
                    && notice.intake.as_ref().is_none_or(|stamp| {
                        identifier(&stamp.notice)
                            && identifier(&stamp.holder.registration)
                            && identifier(&stamp.holder.owner)
                            && stamp.body.len() <= 256
                    })
            })
            || !distinct(self.claims.iter().map(|claim| claim.issue.as_str()))
            || self.claims[0].desk == self.claims[1].desk
            || !distinct(
                self.approvals
                    .iter()
                    .map(|approval| approval.receipt.as_str()),
            )
            || !self.claims.iter().all(|claim| {
                identifier(&claim.issue)
                    && identifier(&claim.approval)
                    && valid_bookmark(&claim.bookmark)
                    && self
                        .registration(&claim.holder.registration)
                        .is_some_and(|owner| claim.holder.matches(owner))
            })
            || !distinct(
                self.claims
                    .iter()
                    .map(|claim| claim.holder.registration.as_str())
                    .chain([self.control.holder.registration.as_str()]),
            )
            || !self
                .registration(&self.control.holder.registration)
                .is_some_and(|owner| self.control.holder.matches(owner))
            || !valid_bookmark(&self.control.bookmark)
        {
            return Err(invalid("Invalid desk incident sources."));
        }
        let key = directory_key(&self.claims[0].bookmark)?;
        let control_key = directory_key(&self.control.bookmark)?;
        if !valid_bookmark(&key)
            || !valid_bookmark(&control_key)
            || key != directory_key(&self.claims[1].bookmark)?
            || key == control_key
            || self
                .claims
                .iter()
                .any(|claim| claim.saved != format!("L/{key}"))
            || self.control.saved != format!("L/{control_key}")
        {
            return Err(invalid("Invalid shared or control slot at intake."));
        }
        Ok(())
    }

    fn registration(&self, id: &str) -> Option<&Registration> {
        self.registrations.iter().find(|record| record.id == id)
    }

    fn candidates(&self, profile: Profile, witness: &Witness) -> Result<Vec<&str>, EngineError> {
        let key = profile.key(&witness.input)?;
        let mut candidates = Vec::new();
        for registration in &self.registrations {
            if profile.key(&registration.name)? == key {
                candidates.push(registration.id.as_str());
            }
        }
        Ok(candidates)
    }

    fn witness_row(report: &mut Report, witness: &Witness, candidates: &[&str]) {
        let matches = if candidates.is_empty() {
            "None".into()
        } else {
            candidates.join(", ")
        };
        report
            .row(
                format!("Witness {}", witness.id.label()),
                [
                    witness.input.clone(),
                    format!("Matched registrations: {matches}"),
                ],
            )
            .inspect
            .push(witness.input.clone());
    }

    fn scope(&self, profile: Profile) -> Result<Scope, String> {
        if !self.dispatch_held {
            return Err("Dispatch is open.".into());
        }
        let [first, second] = self.claims.each_ref().map(|claim| &claim.holder);
        let stamp = |holder: &Holder| {
            self.notices
                .iter()
                .find_map(|notice| {
                    notice.intake.as_ref().filter(|stamp| {
                        &stamp.holder == holder
                            && stamp.notice == notice.id
                            && stamp.body == notice.body
                    })
                })
                .cloned()
                .ok_or_else(|| {
                    format!(
                        "Registration {} has no matching held intake stamp.",
                        holder.registration
                    )
                })
        };
        let admitted = [stamp(first)?, stamp(second)?];
        let unresolved = self
            .notices
            .iter()
            .find(|notice| notice.intake.is_none())
            .ok_or_else(|| "The review hold has no unstamped notice.".to_string())?;
        Ok(Scope {
            incident: self.incident.clone(),
            revision: self.revision.clone(),
            cut: self.cut.clone(),
            profile,
            admitted,
            unresolved: unresolved.id.clone(),
        })
    }

    fn comparison_failure(
        &self,
        profile: Profile,
    ) -> Result<Option<(&Witness, Vec<&str>)>, EngineError> {
        for witness in &self.witnesses {
            let candidates = self.candidates(profile, witness)?;
            if candidates != [witness.registration.as_str()] {
                return Ok(Some((witness, candidates)));
            }
        }
        Ok(None)
    }

    fn file_scope(&self, profile: Profile, report: &mut Report) -> Result<(), EngineError> {
        if let Some((witness, matches)) = self.comparison_failure(profile)? {
            report.check("comparison", false);
            Self::witness_row(report, witness, &matches);
            return Ok(());
        }
        let scope = match self.scope(profile) {
            Ok(scope) => scope,
            Err(reason) => {
                report.check("intake-hold", false);
                report.row("Intake hold", [reason]);
                return Ok(());
            }
        };
        let filed = if let Some(work) = &report.context.desk_incident {
            work.scope.clone()
        } else {
            report.context.desk_incident = Some(Work {
                scope: scope.clone(),
                directory: Directory {
                    locations: [Location::Shared; 2],
                    links: self.claims.each_ref().map(|claim| claim.saved.clone()),
                    filed: false,
                },
            });
            report.transition = Some(Transition::ReplaceWorkspace);
            scope
        };
        report.row(
            "Held scope",
            [
                format!("Incident {} · cut {}", filed.incident, filed.cut),
                format!("Comparison: {}", filed.profile.label()),
            ],
        );
        for stamp in &filed.admitted {
            report.row(
                &stamp.notice,
                [&stamp.holder.registration, &stamp.holder.owner],
            );
        }
        report.row(&filed.unresolved, ["Held for Support · No intake stamp"]);
        Ok(())
    }

    pub(super) fn run(
        &self,
        command: Operation,
        args: &[&str],
        report: &mut Report,
    ) -> Result<(), EngineError> {
        report.transition = Some(Transition::Unchanged);
        let profile = |arg| option::<Profile>(arg, 0, "exact, nfc, nfd or visual");
        match (command, args) {
            (Operation::TestName, [kind, witness]) => {
                let profile = profile(kind)?;
                let selected: Option<WitnessId> = match *witness {
                    "all" => None,
                    value => Some(option(value, 1, "A, B, C or all")?),
                };
                report.row("Comparison", [profile.label()]);
                for witness in &self.witnesses {
                    if selected.is_none_or(|id| id == witness.id) {
                        Self::witness_row(report, witness, &self.candidates(profile, witness)?);
                    }
                }
                return Ok(());
            }
            (Operation::FileScope, [kind]) => return self.file_scope(profile(kind)?, report),
            _ => {}
        }
        let desk = |arg| option(arg, 0, "east or west");
        let action = match (command, args) {
            (Operation::Refs, []) => DirectoryAction::Refs,
            (Operation::TraceRef, [name, entry]) => {
                DirectoryAction::Trace(desk(name)?, option(entry, 1, "fresh or saved")?)
            }
            (Operation::MoveClaim, [name, location]) => {
                DirectoryAction::Move(desk(name)?, option(location, 1, "shared or scoped")?)
            }
            (Operation::RefreshLink, [name]) => DirectoryAction::Refresh(desk(name)?),
            (Operation::FileDirectory, []) => DirectoryAction::File,
            _ => {
                return Err(bad_input(
                    "Incorrect desk operation or argument count.",
                    args.len(),
                ))
            }
        };
        let Some(Work {
            scope,
            directory: mut draft,
        }) = report.context.desk_incident.clone()
        else {
            report.check("hold-scope", false);
            report.row("Directory access", ["No filed intake scope."]);
            return Ok(());
        };
        if self.scope(scope.profile).as_ref() != Ok(&scope)
            || self.comparison_failure(scope.profile)?.is_some()
        {
            report.check("hold-scope", false);
            report.row(
                "Directory access",
                ["The filed scope differs from the current intake."],
            );
            return Ok(());
        }
        let resolver = Resolver::new(self)?;
        if !draft
            .links
            .iter()
            .enumerate()
            .all(|(index, slot)| slot == resolver.shared() || slot == &resolver.scoped[index])
        {
            return Err(bad_input("The saved directory links are invalid.", 0));
        }
        if action.apply(&resolver, &mut draft, report) {
            report.transition = Some(Transition::ReplaceWorkspace);
            report.context.desk_incident = Some(Work {
                scope,
                directory: draft,
            });
        }
        Ok(())
    }
}

// Resolve physical slots first and check ownership on the resulting record.
// A saved slot always addresses the current posting there.
struct Resolver<'a> {
    fixture: &'a Fixture,
    scoped: [String; 2],
}

impl<'a> Resolver<'a> {
    fn new(fixture: &'a Fixture) -> Result<Self, EngineError> {
        let scoped = |claim: &Claim| -> Result<String, EngineError> {
            Ok(format!(
                "S/{}/{}",
                claim.desk.label(),
                directory_key(&claim.bookmark)?
            ))
        };
        Ok(Self {
            fixture,
            scoped: [scoped(&fixture.claims[0])?, scoped(&fixture.claims[1])?],
        })
    }

    fn shared(&self) -> &str {
        &self.fixture.claims[0].saved
    }

    fn slot(&self, index: usize, location: Location) -> &str {
        match location {
            Location::Shared => self.shared(),
            Location::Scoped => &self.scoped[index],
        }
    }

    fn members<'b>(
        &'b self,
        draft: &'b Directory,
        slot: &'b str,
    ) -> impl Iterator<Item = &'b Claim> {
        self.fixture
            .claims
            .iter()
            .enumerate()
            .filter_map(move |(index, claim)| {
                (self.slot(index, draft.locations[index]) == slot).then_some(claim)
            })
    }

    fn resolve(&self, draft: &Directory, slot: &str, expected: Option<&Holder>) -> Open {
        let registration = if slot == self.fixture.control.saved {
            Some(self.fixture.control.holder.registration.as_str())
        } else {
            self.members(draft, slot)
                .next()
                .map(|claim| claim.holder.registration.as_str())
        };
        let (allowed, verdict) = match (
            expected,
            registration.and_then(|id| self.fixture.registration(id)),
        ) {
            (None, _) => (false, "Held for review · No owner stamp"),
            (_, None) => (false, "Refused · Slot empty"),
            (Some(holder), Some(record)) if holder.matches(record) => {
                (true, "Opened · Owner confirmed")
            }
            _ => (false, "Refused · Owner mismatch"),
        };
        Open {
            fields: [
                slot.into(),
                format!("Candidate: {}", registration.unwrap_or("None")),
                verdict.into(),
            ],
            allowed,
        }
    }

    fn trace(&self, draft: &Directory, index: usize, entry: Entry) -> Open {
        let slot = match entry {
            Entry::Fresh => self.slot(index, draft.locations[index]),
            Entry::Saved => &draft.links[index],
        };
        self.resolve(draft, slot, Some(&self.fixture.claims[index].holder))
    }

    fn slot_row(&self, draft: &Directory, slot: &str, report: &mut Report) {
        let members: Vec<_> = self.members(draft, slot).collect();
        let issues: Vec<_> = members.iter().map(|claim| claim.issue.as_str()).collect();
        let candidate = members
            .first()
            .map(|claim| claim.holder.registration.as_str());
        report.row(
            slot,
            [
                format!(
                    "Claims: {}",
                    if issues.is_empty() {
                        "None".into()
                    } else {
                        issues.join(", ")
                    }
                ),
                format!("Candidate: {}", candidate.unwrap_or("None")),
            ],
        );
    }

    fn rows(&self, draft: &Directory, report: &mut Report) {
        self.slot_row(draft, self.shared(), report);
        for (index, claim) in self.fixture.claims.iter().enumerate() {
            self.slot_row(draft, &self.scoped[index], report);
            report.row(
                format!("{} saved link", claim.desk.label()),
                [&draft.links[index]],
            );
        }
    }
}

struct Open {
    fields: [String; 3],
    allowed: bool,
}

enum DirectoryAction {
    Refs,
    Trace(Desk, Entry),
    Move(Desk, Location),
    Refresh(Desk),
    File,
}

impl DirectoryAction {
    fn apply(self, resolver: &Resolver<'_>, draft: &mut Directory, report: &mut Report) -> bool {
        let fixture = resolver.fixture;
        let index = |desk| usize::from(fixture.claims[0].desk != desk);
        if draft.filed && matches!(self, Self::Move(..) | Self::Refresh(..)) {
            report.check("unfiled-draft", false);
            report.row("Directory", ["The directory draft is already filed."]);
            return false;
        }
        match self {
            Self::Refs => {
                resolver.rows(draft, report);
                let control = &fixture.control;
                report.row(
                    "Unrelated link",
                    [
                        &control.bookmark,
                        &control.saved,
                        &control.holder.registration,
                    ],
                );
            }
            Self::Trace(desk, entry) => {
                let request = match entry {
                    Entry::Fresh => "fresh",
                    Entry::Saved => "saved",
                };
                report.row(
                    format!("{} {request} request", desk.label()),
                    resolver.trace(draft, index(desk), entry).fields,
                );
            }
            Self::Move(desk, location) => {
                let index = index(desk);
                let previous = draft.locations[index];
                draft.locations[index] = location;
                resolver.slot_row(draft, resolver.slot(index, previous), report);
                if previous != location {
                    resolver.slot_row(draft, resolver.slot(index, location), report);
                    return true;
                }
            }
            Self::Refresh(desk) => {
                let index = index(desk);
                let fresh = resolver.trace(draft, index, Entry::Fresh);
                if !fresh.allowed {
                    report.check("directory-open", false);
                    report.row(format!("{} fresh request", desk.label()), fresh.fields);
                    return false;
                }
                let [slot, _, _] = fresh.fields;
                let prior = std::mem::replace(&mut draft.links[index], slot);
                report.row("Previous saved link", [&prior]);
                report.row(
                    format!("{} saved request", desk.label()),
                    resolver.trace(draft, index, Entry::Saved).fields,
                );
                return prior != draft.links[index];
            }
            Self::File => {
                for (index, claim) in fixture.claims.iter().enumerate() {
                    for (entry, request) in [(Entry::Fresh, "fresh"), (Entry::Saved, "saved")] {
                        let open = resolver.trace(draft, index, entry);
                        if !open.allowed {
                            report.check("directory-open", false);
                            report.row(
                                format!("{} {request} request", claim.desk.label()),
                                open.fields,
                            );
                            return false;
                        }
                    }
                    if !fixture.approvals.iter().any(|approval| {
                        approval.receipt == claim.approval
                            && approval.registration == claim.holder.registration
                            && approval.owner == claim.holder.owner
                    }) {
                        report.check("protected-records", false);
                        report.row(&claim.issue, ["No matching source approval."]);
                        return false;
                    }
                }
                let bare = resolver.resolve(draft, resolver.shared(), None);
                let control = &fixture.control;
                let unaffected = resolver.resolve(draft, &control.saved, Some(&control.holder));
                if bare.allowed || !unaffected.allowed {
                    report.check("protected-records", false);
                    report.row("Unstamped request", bare.fields);
                    report.row("Unrelated saved link", unaffected.fields);
                    return false;
                }
                report.row("Unstamped request", bare.fields);
                report.row("Unrelated saved link", unaffected.fields);
                for claim in &fixture.claims {
                    report.row(
                        &claim.issue,
                        [&claim.bookmark, &claim.holder.registration, &claim.approval],
                    );
                }
                resolver.rows(draft, report);
                return !std::mem::replace(&mut draft.filed, true);
            }
        }
        false
    }
}
