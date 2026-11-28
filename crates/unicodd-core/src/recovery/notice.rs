use serde::{Deserialize, Serialize};

use super::{
    bad_input, distinct, identifier, invalid, normalize, option, Context, EngineError, Evidence,
    Form, Handoff, Operation, Report, TextTransfer, Transition, VERSION,
};
use crate::unicode::remove_scalar;

#[derive(Deserialize)]
#[serde(rename_all = "kebab-case")]
enum Kind {
    NoticeReplay,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Fixture {
    version: u32,
    #[serde(rename = "kind")]
    _kind: Kind,
    revision: String,
    incident: String,
    scope: Scope,
    samples: Vec<Sample>,
}

#[derive(Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct Scope {
    id: String,
    incident: String,
    notice: String,
    host: String,
    sender: String,
    recipient: String,
    writer: String,
    retained_run: String,
    escrow_resource: String,
}

#[derive(Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct RestoredCopy {
    notice: String,
    incident: String,
    recipient: String,
    header_order: [Stage; 3],
    envelope_order: [Stage; 3],
    fixture_revision: String,
}

#[derive(Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Branch {
    Header,
    Envelope,
}

#[derive(Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Stage {
    Hold,
    Strip,
    Lookup,
    Size,
    Guard,
    Resolve,
}

impl Stage {
    fn label(self) -> &'static str {
        match self {
            Self::Hold => "hold",
            Self::Strip => "strip",
            Self::Lookup => "lookup",
            Self::Size => "size",
            Self::Guard => "guard",
            Self::Resolve => "resolve",
        }
    }
}

impl Branch {
    fn stages(self) -> [Stage; 3] {
        match self {
            Self::Header => [Stage::Hold, Stage::Strip, Stage::Lookup],
            Self::Envelope => [Stage::Size, Stage::Guard, Stage::Resolve],
        }
    }

    fn valid_order(self, order: [Stage; 3]) -> bool {
        self.stages().iter().all(|stage| order.contains(stage))
    }

    fn parse_order(self, text: &str, index: usize) -> Result<[Stage; 3], EngineError> {
        let allowed = self.stages().map(Stage::label).join(", ");
        let invalid_order = || {
            bad_input(
                format!("Use each stage once, separated by commas: {allowed}."),
                index,
            )
        };
        let pieces: Vec<_> = text.split(',').map(str::trim_ascii).collect();
        let [first, second, third] = pieces.as_slice() else {
            return Err(invalid_order());
        };
        let parse = |name: &str| {
            self.stages()
                .into_iter()
                .find(|stage| stage.label() == name)
                .ok_or_else(&invalid_order)
        };
        let order = [parse(first)?, parse(second)?, parse(third)?];
        if !self.valid_order(order) {
            return Err(invalid_order());
        }
        Ok(order)
    }

    fn orders(self) -> [[Stage; 3]; 6] {
        let [a, b, c] = self.stages();
        [
            [a, b, c],
            [a, c, b],
            [b, a, c],
            [b, c, a],
            [c, a, b],
            [c, b, a],
        ]
    }
}

#[derive(Deserialize)]
#[serde(tag = "branch", rename_all = "lowercase", deny_unknown_fields)]
enum Sample {
    Header {
        id: String,
        input: String,
        retained: HeaderRetained,
    },
    Envelope {
        id: String,
        input: String,
        retained: EnvelopeRetained,
    },
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct HeaderRetained {
    hold: Option<bool>,
    lookup: Option<String>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct EnvelopeRetained {
    size: Option<usize>,
    guard: Option<bool>,
    resolve: Option<String>,
}

#[derive(PartialEq, Eq)]
enum Observed {
    Held(bool),
    Text(String),
    Bytes(usize),
    Slot(String),
}

impl Observed {
    fn description(&self, stage: Stage) -> String {
        let label = stage.label();
        match self {
            Self::Held(true) => format!("{label} present"),
            Self::Held(false) => format!("{label} clear"),
            Self::Text(text) => format!("{label} → {text}"),
            Self::Bytes(bytes) => format!(
                "{label} {bytes} UTF-8 bytes · {}",
                if *bytes <= 6 {
                    "within capacity"
                } else {
                    "over capacity"
                }
            ),
            Self::Slot(slot) => format!("{label} {slot}"),
        }
    }
}

struct Step {
    stage: Stage,
    input: String,
    observed: Observed,
    replacement: Option<String>,
}

impl Step {
    fn description(&self) -> String {
        let mut description = self.observed.description(self.stage);
        if let Some(replacement) = &self.replacement {
            description.push_str(" · text ");
            description.push_str(replacement);
        }
        description
    }
}

impl Sample {
    fn id(&self) -> &str {
        match self {
            Self::Header { id, .. } | Self::Envelope { id, .. } => id,
        }
    }

    fn input(&self) -> &str {
        match self {
            Self::Header { input, .. } | Self::Envelope { input, .. } => input,
        }
    }

    fn branch(&self) -> Branch {
        match self {
            Self::Header { .. } => Branch::Header,
            Self::Envelope { .. } => Branch::Envelope,
        }
    }

    fn retained(&self, stage: Stage) -> Option<Observed> {
        match (self, stage) {
            (Self::Header { retained, .. }, Stage::Hold) => retained.hold.map(Observed::Held),
            (Self::Header { retained, .. }, Stage::Lookup) => {
                retained.lookup.clone().map(Observed::Slot)
            }
            (Self::Envelope { retained, .. }, Stage::Guard) => retained.guard.map(Observed::Held),
            (Self::Envelope { retained, .. }, Stage::Size) => retained.size.map(Observed::Bytes),
            (Self::Envelope { retained, .. }, Stage::Resolve) => {
                retained.resolve.clone().map(Observed::Slot)
            }
            _ => None,
        }
    }

    fn expected(&self, stage: Stage) -> String {
        self.retained(stage).map_or_else(
            || "No observation retained".into(),
            |value| value.description(stage),
        )
    }

    fn replay(
        &self,
        [first, second, third]: [Stage; 3],
        recipient: &str,
    ) -> Result<[Step; 3], EngineError> {
        let resolve = |buffer: &str| {
            match buffer {
                "Mira" => recipient,
                "ops" => "ops",
                _ => "miss",
            }
            .to_owned()
        };
        let mut buffer = self.input().to_owned();
        let mut run = |stage| -> Result<Step, EngineError> {
            let input = buffer.clone();
            let mut replacement = None;
            let observed = match stage {
                Stage::Hold => Observed::Held(buffer.contains("Mira")),
                Stage::Strip => {
                    buffer = remove_scalar(&buffer, '\u{200B}');
                    Observed::Text(buffer.clone())
                }
                Stage::Lookup => Observed::Slot(resolve(&buffer)),
                Stage::Size => Observed::Bytes(buffer.len()),
                Stage::Guard => Observed::Held(normalize(&buffer, Form::NFC)? == "Mira"),
                Stage::Resolve => {
                    buffer = normalize(&buffer, Form::NFKC)?;
                    replacement = Some(buffer.clone());
                    Observed::Slot(resolve(&buffer))
                }
            };
            Ok(Step {
                stage,
                input,
                observed,
                replacement,
            })
        };
        Ok([run(first)?, run(second)?, run(third)?])
    }

    fn observed_difference(&self, step: &Step) -> bool {
        self.retained(step.stage)
            .is_some_and(|value| value != step.observed)
    }
}

impl Fixture {
    pub(super) fn validate(&self) -> Result<(), EngineError> {
        let scope = &self.scope;
        let registration =
            |text: &str| text.len() == 7 && text.bytes().all(|byte| byte.is_ascii_digit());
        if self.version != VERSION
            || !identifier(&self.revision)
            || !identifier(&self.incident)
            || scope.incident != self.incident
            || scope.notice.len() != 4
            || !scope.notice.bytes().all(|byte| byte.is_ascii_digit())
            || scope.id != format!("{}-{}", self.incident, scope.notice)
            || scope.retained_run != format!("R-{}", scope.notice)
            || ![&scope.host, &scope.writer, &scope.escrow_resource]
                .into_iter()
                .all(|value| identifier(value))
            || !registration(&scope.sender)
            || !registration(&scope.recipient)
            || scope.sender == scope.recipient
        {
            return Err(invalid("Invalid notice scope or fixture revision."));
        }
        let coverage = [
            ("H-11", Branch::Header, &[Stage::Hold][..]),
            ("H-12", Branch::Header, &[Stage::Lookup][..]),
            ("H-13", Branch::Header, &[Stage::Lookup][..]),
            ("E-21", Branch::Envelope, &[Stage::Size][..]),
            (
                "E-22",
                Branch::Envelope,
                &[Stage::Guard, Stage::Resolve][..],
            ),
        ];
        if self.samples.len() != coverage.len() || !distinct(self.samples.iter().map(Sample::id)) {
            return Err(invalid("Expected five unique notice sample IDs."));
        }
        for (id, branch, retained) in coverage {
            let valid = self
                .samples
                .iter()
                .find(|sample| sample.id() == id)
                .is_some_and(|sample| {
                    sample.branch() == branch
                        && !sample.input().is_empty()
                        && sample.input().len() <= 64
                        && branch
                            .stages()
                            .iter()
                            .all(|stage| match sample.retained(*stage) {
                                Some(Observed::Bytes(size)) => {
                                    retained.contains(stage) && size <= 64
                                }
                                Some(Observed::Slot(slot)) => {
                                    retained.contains(stage)
                                        && [scope.recipient.as_str(), "ops", "miss"]
                                            .contains(&slot.as_str())
                                }
                                Some(_) => retained.contains(stage),
                                None => !retained.contains(stage),
                            })
                });
            if !valid {
                return Err(invalid(format!(
                    "Invalid or incomplete retained observations for {id}."
                )));
            }
        }
        for branch in [Branch::Header, Branch::Envelope] {
            let mut possible = false;
            for order in branch.orders() {
                possible |= self.matches(branch, order)?;
            }
            if !possible {
                return Err(invalid(
                    "The retained notice observations contradict every order of a branch.",
                ));
            }
        }
        Ok(())
    }

    fn matches(&self, branch: Branch, order: [Stage; 3]) -> Result<bool, EngineError> {
        if !branch.valid_order(order) {
            return Ok(false);
        }
        for sample in self
            .samples
            .iter()
            .filter(|sample| sample.branch() == branch)
        {
            if sample
                .replay(order, &self.scope.recipient)?
                .iter()
                .any(|step| sample.observed_difference(step))
            {
                return Ok(false);
            }
        }
        Ok(true)
    }

    fn valid_copy(&self, copy: &RestoredCopy) -> Result<bool, EngineError> {
        Ok(copy.notice == self.scope.notice
            && copy.incident == self.incident
            && copy.recipient == self.scope.recipient
            && copy.fixture_revision == self.revision
            && self.matches(Branch::Header, copy.header_order)?
            && self.matches(Branch::Envelope, copy.envelope_order)?)
    }

    fn trial(
        &self,
        branch: Branch,
        order: [Stage; 3],
        selector: &str,
        report: &mut Report,
    ) -> Result<(), EngineError> {
        if selector != "all"
            && !self
                .samples
                .iter()
                .any(|sample| sample.id() == selector && sample.branch() == branch)
        {
            return Err(bad_input("Choose a sample from this branch, or all.", 2));
        }
        for sample in self.samples.iter().filter(|sample| {
            sample.branch() == branch && (selector == "all" || sample.id() == selector)
        }) {
            let steps = sample.replay(order, &self.scope.recipient)?;
            if selector == "all" {
                let retained = steps
                    .iter()
                    .map(|step| {
                        sample.retained(step.stage).map_or_else(
                            || format!("{} · No observation retained", step.stage.label()),
                            |value| value.description(step.stage),
                        )
                    })
                    .collect::<Vec<_>>()
                    .join(" · ");
                let actual = steps
                    .iter()
                    .map(Step::description)
                    .collect::<Vec<_>>()
                    .join(" · ");
                let row = report.row(
                    sample.id(),
                    [
                        sample.input().into(),
                        format!("Retained · {retained}"),
                        format!("This run · {actual}"),
                    ],
                );
                row.inspect.push(sample.input().into());
                row.transfer = Some(TextTransfer {
                    label: "Use sample ID",
                    text: sample.id().into(),
                });
                row.serialized = Some(sample.input().into());
                row.copy_label = Some("Copy sample text");
            } else {
                for step in steps {
                    let row = report.row(
                        step.stage.label(),
                        [
                            step.input.clone(),
                            format!("Retained · {}", sample.expected(step.stage)),
                            format!("This run · {}", step.description()),
                        ],
                    );
                    row.inspect.push(step.input);
                    if let Some(output) = step.replacement {
                        row.inspect.push(output);
                    }
                }
            }
        }
        Ok(())
    }

    fn restore(
        &self,
        header: [Stage; 3],
        envelope: [Stage; 3],
        scope: Option<&Scope>,
        committed: Option<&Handoff>,
        report: &mut Report,
    ) -> Result<(), EngineError> {
        let mut observations_match = true;
        for sample in &self.samples {
            let order = match sample.branch() {
                Branch::Header => header,
                Branch::Envelope => envelope,
            };
            for step in sample
                .replay(order, &self.scope.recipient)?
                .iter()
                .filter(|step| sample.observed_difference(step))
            {
                observations_match = false;
                report.row(
                    sample.id(),
                    [
                        format!("Retained · {}", sample.expected(step.stage)),
                        format!("This run · {}", step.description()),
                    ],
                );
            }
        }
        report.check("observations", observations_match);
        let filed = if let Some(Handoff {
            version: VERSION,
            incident,
            revision,
            evidence: Evidence::Notice { restored_copy },
        }) = committed
        {
            if incident == &self.incident
                && revision == &self.revision
                && self.valid_copy(restored_copy)?
            {
                Some(restored_copy)
            } else {
                None
            }
        } else {
            None
        };
        report.check(
            "escrow-scope",
            scope == Some(&self.scope) && (committed.is_none() || filed.is_some()),
        );
        if report.solved {
            let staged = report.context.notice.as_ref();
            let copy = match (filed, staged) {
                (Some(copy), _) => copy.clone(),
                (_, Some(copy)) if self.valid_copy(copy)? => copy.clone(),
                _ => RestoredCopy {
                    notice: self.scope.notice.clone(),
                    incident: self.incident.clone(),
                    recipient: self.scope.recipient.clone(),
                    header_order: header,
                    envelope_order: envelope,
                    fixture_revision: self.revision.clone(),
                },
            };
            report.context = Context {
                notice: Some(copy.clone()),
                ..Context::default()
            };
            report.handoff = Some(Handoff {
                version: VERSION,
                incident: self.incident.clone(),
                revision: self.revision.clone(),
                evidence: Evidence::Notice {
                    restored_copy: copy,
                },
            });
            report.transition = Some(Transition::ReplaceWorkspace);
        }
        Ok(())
    }

    pub(super) fn run(
        &self,
        command: Operation,
        args: &[&str],
        scope: Option<&Scope>,
        committed: Option<&Handoff>,
        report: &mut Report,
    ) -> Result<(), EngineError> {
        report.transition = Some(Transition::Unchanged);
        match (command, args) {
            (Operation::RouteTrial, [branch, order, selector]) => {
                let branch: Branch = option(branch, 0, "header or envelope")?;
                self.trial(branch, branch.parse_order(order, 1)?, selector, report)
            }
            (Operation::RestoreNotice, [header, envelope]) => self.restore(
                Branch::Header.parse_order(header, 0)?,
                Branch::Envelope.parse_order(envelope, 1)?,
                scope,
                committed,
                report,
            ),
            (Operation::RouteTrial | Operation::RestoreNotice, _) => Err(bad_input(
                "Incorrect number of operation arguments.",
                args.len(),
            )),
            _ => Err(invalid(
                "This operation is unavailable for the standalone notice fixture.",
            )),
        }
    }
}
