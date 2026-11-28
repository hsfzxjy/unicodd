use serde::{Deserialize, Serialize};

use super::{
    bad_input, casing, distinct, identifier, invalid, option, Approval, CaseProfile, Context,
    Dataset, EngineError, Evidence, Operation, Receipt, Report, TextTransfer, Transition, VERSION,
};

const KEY_LIMIT: usize = 64;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Fixture {
    version: u32,
    papers: Vec<Paper>,
    observations: Vec<Observation>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Paper {
    handle: String,
    channel: String,
    backing: Backing,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "kebab-case", deny_unknown_fields)]
enum Backing {
    Consent { id: String },
    DryRun { id: String },
}

impl Backing {
    fn id(&self) -> &str {
        match self {
            Self::Consent { id } | Self::DryRun { id } => id,
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Observation {
    appeal: String,
    intake_key: String,
    desk_key: String,
}

#[derive(Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct Claim {
    appeal: String,
    handle: String,
    intake_key: String,
    desk_key: String,
    registration: String,
    owner: String,
    receipt: String,
}

impl Claim {
    fn approval(&self) -> Approval {
        Approval {
            registration: self.registration.clone(),
            owner: self.owner.clone(),
            receipt: self.receipt.clone(),
        }
    }
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Shard {
    Intake,
    Desk,
}

impl Shard {
    fn profile(self) -> CaseProfile {
        match self {
            Self::Intake => CaseProfile::Und,
            Self::Desk => CaseProfile::Tr,
        }
    }
}

impl Fixture {
    pub(super) fn validate(&self, data: &Dataset) -> Result<(), EngineError> {
        if self.version != VERSION
            || self.papers.len() != 4
            || self.observations.len() != data.registrations.len()
            || !distinct(self.papers.iter().map(|paper| paper.handle.as_str()))
            || !distinct(self.papers.iter().map(|paper| paper.backing.id()))
            || !distinct(self.observations.iter().map(|row| row.appeal.as_str()))
            || !self.papers.iter().all(|paper| {
                identifier(&paper.handle)
                    && identifier(paper.backing.id())
                    && !paper.channel.is_empty()
                    && paper.channel.len() <= KEY_LIMIT
                    && match &paper.backing {
                        Backing::Consent { id } => data.receipt(id).is_some_and(|receipt| {
                            receipt.verified
                                && !receipt.diagnostic
                                && receipt.channel == paper.channel
                        }),
                        Backing::DryRun { id } => data.receipt(id).is_none(),
                    }
            })
        {
            return Err(invalid(
                "Invalid broker exercise quartet or observation list.",
            ));
        }
        for observation in &self.observations {
            if [&observation.intake_key, &observation.desk_key]
                .iter()
                .any(|key| key.is_empty() || key.len() > KEY_LIMIT)
                || self.expected_claim(data, observation)?.is_none()
            {
                return Err(invalid(
                    "Broker keys must select the authentic consent for each appeal.",
                ));
            }
        }
        Ok(())
    }

    fn members(&self, shard: Shard, key: &str) -> Result<Vec<&Paper>, EngineError> {
        let mut matches = Vec::new();
        for paper in &self.papers {
            if shard.profile().map(&paper.channel)? == key {
                matches.push(paper);
            }
        }
        matches.sort_unstable_by(|left, right| left.handle.cmp(&right.handle));
        Ok(matches)
    }

    fn intersection(&self, observation: &Observation) -> Result<Option<&Paper>, EngineError> {
        let intake = self.members(Shard::Intake, &observation.intake_key)?;
        let desk = self.members(Shard::Desk, &observation.desk_key)?;
        let common: Vec<_> = intake
            .into_iter()
            .filter(|paper| desk.iter().any(|other| paper.handle == other.handle))
            .collect();
        Ok(match common.as_slice() {
            [paper] => Some(*paper),
            _ => None,
        })
    }

    fn owned_receipt<'a>(data: &'a Dataset, appeal: &str, paper: &Paper) -> Option<&'a Receipt> {
        let Backing::Consent { id } = &paper.backing else {
            return None;
        };
        let receipt = data.receipt(id)?;
        let appeal = data.authentic_appeals().find(|row| row.id == appeal)?;
        (receipt.verified
            && !receipt.diagnostic
            && receipt.registration == appeal.registration
            && data.registrations.iter().any(|record| {
                record.verified
                    && record.id == receipt.registration
                    && record.owner == receipt.owner
            }))
        .then_some(receipt)
    }

    fn claim(observation: &Observation, paper: &Paper, receipt: &Receipt) -> Claim {
        Claim {
            appeal: observation.appeal.clone(),
            handle: paper.handle.clone(),
            intake_key: observation.intake_key.clone(),
            desk_key: observation.desk_key.clone(),
            registration: receipt.registration.clone(),
            owner: receipt.owner.clone(),
            receipt: receipt.id.clone(),
        }
    }

    fn expected_claim(
        &self,
        data: &Dataset,
        observation: &Observation,
    ) -> Result<Option<Claim>, EngineError> {
        Ok(self.intersection(observation)?.and_then(|paper| {
            Self::owned_receipt(data, &observation.appeal, paper)
                .map(|receipt| Self::claim(observation, paper, receipt))
        }))
    }

    fn restore_claims(
        &self,
        data: &Dataset,
        in_scope: bool,
        report: &mut Report,
    ) -> Result<(), EngineError> {
        let claims = &mut report.context.broker_claims;
        if !in_scope
            || claims.len() > self.observations.len()
            || !distinct(claims.iter().map(|claim| claim.appeal.as_str()))
        {
            claims.clear();
        }
        let mut validated = Vec::new();
        for observation in &self.observations {
            if let Some(claim) = self.expected_claim(data, observation)? {
                if claims.contains(&claim) {
                    validated.push(claim);
                }
            }
        }
        validated.sort_unstable_by(|left, right| left.appeal.cmp(&right.appeal));
        report.context = Context {
            receipts: validated
                .iter()
                .map(|claim| claim.receipt.clone())
                .collect(),
            broker_claims: validated,
            ..Context::default()
        };
        Ok(())
    }

    fn fetch(
        &self,
        data: &Dataset,
        appeal: &str,
        handle: &str,
        keys: [&str; 2],
        report: &mut Report,
    ) -> Result<(), EngineError> {
        let observation = self.observations.iter().find(|row| {
            row.appeal == appeal && [row.intake_key.as_str(), row.desk_key.as_str()] == keys
        });
        report.check("claim-keys", observation.is_some());
        let Some(observation) = observation else {
            return Ok(());
        };
        let paper = self
            .intersection(observation)?
            .filter(|paper| paper.handle == handle);
        report.check("unique-claim", paper.is_some());
        let Some(paper) = paper else { return Ok(()) };
        let receipt = Self::owned_receipt(data, appeal, paper);
        report.check("owner-match", receipt.is_some());
        let Some(receipt) = receipt else {
            return Ok(());
        };
        let claim = Self::claim(observation, paper, receipt);
        if !report.context.broker_claims.contains(&claim) {
            report.context.broker_claims.push(claim);
            report
                .context
                .broker_claims
                .sort_unstable_by(|left, right| left.appeal.cmp(&right.appeal));
            report.context.receipts.insert(receipt.id.clone());
            report.transition = Some(Transition::ReplaceWorkspace);
        }
        report
            .row(
                "Retrieved receipt",
                [&receipt.id, &receipt.registration, &receipt.owner],
            )
            .transfer = Some(TextTransfer {
            label: "Use receipt ID",
            text: receipt.id.clone(),
        });
        Ok(())
    }

    fn bind(data: &Dataset, ids: [&str; 2], report: &mut Report) {
        report.check("consent-single-use", ids[0] != ids[1]);
        let claims = &report.context.broker_claims;
        let approvals: Vec<_> = data
            .registrations
            .iter()
            .filter_map(|record| {
                claims
                    .iter()
                    .find(|claim| {
                        claim.registration == record.id && ids.contains(&claim.receipt.as_str())
                    })
                    .map(Claim::approval)
            })
            .collect();
        report.check(
            "receipts-retrieved",
            ids.iter().all(|id| report.context.receipts.contains(*id)),
        );
        report.check("owner-match", data.valid_approvals(&approvals));
        if report.solved {
            Self::authorization(data, approvals, report);
        }
    }

    fn authorization(data: &Dataset, approvals: Vec<Approval>, report: &mut Report) {
        for approval in &approvals {
            report.row(&approval.registration, [&approval.receipt, &approval.owner]);
        }
        report.handoff = Some(data.handoff(Evidence::Approvals { approvals }));
        report.transition = Some(Transition::ReplaceWorkspace);
    }

    pub(super) fn run(
        &self,
        data: &Dataset,
        command: Operation,
        args: &[&str],
        prior: Option<&Evidence>,
        committed: Option<&Evidence>,
        report: &mut Report,
    ) -> Result<(), EngineError> {
        report.transition = Some(Transition::Unchanged);
        if let (Operation::Casing, [profile, label]) = (command, args) {
            return casing(
                option(profile, 0, "und, tr, az, lt, or fold")?,
                label,
                report,
            );
        }
        let in_scope =
            matches!(prior, Some(Evidence::Appeals { records }) if data.valid_appeals(records));
        if matches!(command, Operation::Lookup) {
            report.declared_checks = vec!["appeal-handoff"];
        }
        self.restore_claims(data, in_scope, report)?;
        if matches!(
            command,
            Operation::Lookup
                | Operation::FetchConsent
                | Operation::BindConsents
                | Operation::ReviewConsents
        ) {
            report.check("appeal-handoff", in_scope);
        }
        match (command, args) {
            (Operation::Lookup, [name, query]) => {
                let shard: Shard = option(name, 0, "intake or desk")?;
                if query.len() > KEY_LIMIT {
                    return Err(bad_input("The query exceeds 64 UTF-8 bytes.", 1));
                }
                if in_scope {
                    let key = shard.profile().map(query)?;
                    let members = self.members(shard, &key)?;
                    report.row("Shard · query", [*name, query]);
                    let row = report.row("Mapped key", [&key]);
                    row.inspect.push(key.clone());
                    row.transfer = Some(TextTransfer {
                        label: "Use mapped key",
                        text: key,
                    });
                    if members.is_empty() {
                        report.row("Candidate handles", ["None"]);
                    } else {
                        report.row(
                            "Candidate handles",
                            members.iter().map(|paper| &paper.handle),
                        );
                    }
                }
            }
            (Operation::FetchConsent, [appeal, handle, intake, desk]) if in_scope => {
                self.fetch(data, appeal, handle, [intake, desk], report)?;
            }
            (Operation::BindConsents | Operation::ReviewConsents, [first, second]) if in_scope => {
                Self::bind(data, [first, second], report);
            }
            (Operation::ReviewConsents, []) if in_scope => {
                if let Some(Evidence::Approvals { approvals }) = committed {
                    report.check("owner-match", data.valid_approvals(approvals));
                    if report.solved {
                        Self::authorization(data, approvals.clone(), report);
                    }
                }
            }
            (Operation::FetchConsent, [_, _, _, _])
            | (Operation::BindConsents | Operation::ReviewConsents, [_, _])
            | (Operation::ReviewConsents, []) => {}
            (
                Operation::Casing
                | Operation::Lookup
                | Operation::FetchConsent
                | Operation::BindConsents
                | Operation::ReviewConsents,
                _,
            ) => {
                return Err(bad_input(
                    "Incorrect number of operation arguments.",
                    args.len(),
                ));
            }
            _ => {
                return Err(invalid(
                    "This operation is unavailable for the broker exercise.",
                ))
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{from_str, from_value, Value};

    #[test]
    fn checks_native_partitions_and_requires_the_recorded_key_pair() {
        let mut authored: Value = from_str(include_str!(
            "../../../../public/content/recovery/8c2f.json"
        ))
        .unwrap();
        authored["exercise"] = from_str(include_str!(
            "../../../../public/content/scenarios/005-the-handshake/exercise.json"
        ))
        .unwrap();
        let data: Dataset = from_value(authored).unwrap();
        let Some(super::super::Exercise::BrokerClaims(fixture)) = &data.exercise else {
            panic!("Missing broker fixture")
        };
        fixture.validate(&data).unwrap();

        let handles = |shard, key| {
            fixture
                .members(shard, key)
                .unwrap()
                .into_iter()
                .map(|paper| paper.handle.as_str())
                .collect::<Vec<_>>()
        };
        assert_eq!(handles(Shard::Intake, "iris"), ["BX-17", "BX-31"]);
        assert_eq!(handles(Shard::Desk, "ırıs"), ["BX-08", "BX-17"]);
        assert_eq!(handles(Shard::Desk, "iris"), ["BX-31", "BX-42"]);
        assert_eq!(
            Shard::Intake.profile().map("İRİS").unwrap().into_bytes(),
            [0x69, 0xcc, 0x87, 0x72, 0x69, 0xcc, 0x87, 0x73]
        );

        let mut report = Report::new(Context::default(), Operation::FetchConsent);
        fixture
            .fetch(&data, "AP-1842", "BX-17", ["iris", "IRIS"], &mut report)
            .unwrap();
        assert!(!report.solved);
        assert!(report.context.broker_claims.is_empty());
        let mut report = Report::new(Context::default(), Operation::FetchConsent);
        fixture
            .fetch(&data, "AP-1842", "BX-17", ["iris", "ırıs"], &mut report)
            .unwrap();
        assert!(report.solved);
        assert!(report.context.receipts.contains("RC-1842"));
    }
}
