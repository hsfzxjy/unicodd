use std::ops::Range;

use serde::{Deserialize, Serialize};

use super::{
    build, digest, fields, original, show_surface, span, Dataset, Document, EngineError, ErrorCode,
    JsonString, Options, Pipeline, Policy, Receipt, Report, Selector,
};
use crate::{
    dossier::{
        search,
        spans::{coordinates, utf16_byte_at},
        Command, PublicationReview, SELECTION_VERSION, VERSION,
    },
    recovery::Transition,
};

const MAX_PATCHES: usize = 4;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Style {
    Marker,
    Omit,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(in crate::dossier) struct Patch {
    pub(super) record: String,
    pub(super) start_byte: usize,
    pub(super) end_byte: usize,
    style: Style,
}

impl Patch {
    pub(super) fn marker<'a>(&self, policy: &'a Policy) -> &'a str {
        match self.style {
            Style::Marker => &policy.marker,
            Style::Omit => "",
        }
    }
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Unit {
    Bytes,
    Utf16,
    Json,
}

impl Unit {
    fn parse(text: &str) -> Option<Self> {
        match text {
            "bytes" => Some(Self::Bytes),
            "utf16" => Some(Self::Utf16),
            "json" => Some(Self::Json),
            _ => None,
        }
    }

    fn label(self) -> &'static str {
        match self {
            Self::Bytes => "Body UTF-8",
            Self::Utf16 => "Body UTF-16",
            Self::Json => "Raw JSON UTF-8",
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Annotation {
    record: String,
    unit: Unit,
    start: usize,
    end: usize,
    note: String,
    source_digest: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(in crate::dossier) struct PatchExercise {
    version: u32,
    annotations: Vec<Annotation>,
}

fn decimal_range(text: &str) -> Option<Range<usize>> {
    let (start, end) = text.split_once('-')?;
    if ![start, end]
        .iter()
        .all(|edge| !edge.is_empty() && edge.bytes().all(|value| value.is_ascii_digit()))
    {
        return None;
    }
    super::parse_range(text)
}

fn decoded_range(
    body: &JsonString,
    unit: Unit,
    range: Range<usize>,
) -> Result<Range<usize>, &'static str> {
    if range.is_empty() {
        return Err("Supply a nonempty half-open range with start before end.");
    }
    match unit {
        Unit::Bytes if range.end > body.value.len() => {
            Err("The UTF-8 range is outside the decoded body.")
        }
        Unit::Bytes => body
            .value
            .get(range.clone())
            .map(|_| range)
            .ok_or("The UTF-8 endpoint cuts a source scalar."),
        Unit::Json => {
            if !body
                .raw_range()
                .is_some_and(|raw| range.start >= raw.start && range.end <= raw.end)
            {
                return Err("The raw JSON range must refer to the original body value.");
            }
            body.decoded_span(range)
                .ok_or("The raw JSON endpoint cuts an escape or a source scalar.")
        }
        Unit::Utf16 => {
            Ok(utf16_byte_at(&body.value, range.start)?..utf16_byte_at(&body.value, range.end)?)
        }
    }
}

fn show_span(document: &Document, body: &JsonString, decoded: Range<usize>, report: &mut Report) {
    let raw = body
        .raw_span(decoded.clone())
        .expect("validated scalar boundaries");
    let row = report.row("Decoded body", []);
    row.source = Some(search::context(
        &body.value,
        coordinates(&body.value, decoded),
    ));
    report.row("Raw JSON", []).source = Some(search::context(
        &document.json,
        coordinates(&document.json, raw),
    ));
}

pub(super) fn valid_table(policy: &Policy, patches: &[Patch]) -> bool {
    patches.len() <= MAX_PATCHES
        && patches
            .windows(2)
            .all(|pair| pair[0].record < pair[1].record)
        && patches.iter().all(|patch| {
            patch.start_byte < patch.end_byte
                && policy
                    .documents
                    .iter()
                    .find(|document| document.record == patch.record)
                    .is_some_and(|document| {
                        fields(document)["body"]
                            .value
                            .get(patch.start_byte..patch.end_byte)
                            .is_some()
                    })
        })
}

pub(super) fn projection_options<'a>(policy: &'a Policy, patches: &'a [Patch]) -> Options<'a> {
    Options {
        selector: Selector::Patches(patches),
        marker: &policy.marker,
        pipeline: Pipeline::Fresh,
    }
}

fn style_name(style: Style) -> &'static str {
    match style {
        Style::Marker => "marker",
        Style::Omit => "omit",
    }
}

fn staged_rows(policy: &Policy, patches: &[Patch], report: &mut Report) {
    report.row(
        "Staged body patches",
        [format!(
            "{} of {} records",
            patches.len(),
            policy.documents.len()
        )],
    );
    for document in &policy.documents {
        let status = patches
            .iter()
            .find(|patch| patch.record == document.record)
            .map_or_else(
                || "Patch missing".into(),
                |patch| {
                    format!(
                        "Body UTF-8 [{},{}) · {}",
                        patch.start_byte,
                        patch.end_byte,
                        style_name(patch.style)
                    )
                },
            );
        report.row(&document.record, [status]);
    }
}

impl PatchExercise {
    fn validate<'a>(&self, dataset: &'a Dataset) -> Result<&'a Policy, EngineError> {
        let invalid = |message| EngineError::new(ErrorCode::InvalidProgram, message);
        let policy = dataset
            .publication
            .as_ref()
            .ok_or_else(|| invalid("Patch review requires the sealed disclosure sources."))?;
        if self.version != VERSION
            || policy.version != "release-policy-2"
            || policy.marker != "[withheld]"
            || policy.documents.len() != MAX_PATCHES
            || self.annotations.len() != MAX_PATCHES
        {
            return Err(invalid(
                "The annotation sheet must cover the four sealed review sources.",
            ));
        }
        for (note, document) in self.annotations.iter().zip(&policy.documents) {
            if note.record != document.record
                || note.source_digest != digest(document.json.as_bytes())
            {
                return Err(invalid(
                    "A review source differs from its sealed original JSON digest.",
                ));
            }
            let source = fields(document);
            let window = decoded_range(&source["body"], note.unit, note.start..note.end).ok();
            let protected = span(document);
            if note.note.is_empty()
                || note.note.len() > 512
                || matches!(note.unit, Unit::Bytes)
                || !window.is_some_and(|window| {
                    window != protected
                        && window.start < protected.end
                        && protected.start < window.end
                })
            {
                return Err(invalid("The annotation window must intersect the protected body value at exact boundaries."));
            }
        }
        Ok(policy)
    }

    fn inspect(&self, policy: &Policy, args: &[String], selection: Receipt, report: &mut Report) {
        if args[0] == "selected" {
            report.row("Catalog selection", [selection.digest]);
            for document in &policy.documents {
                report.row(&document.record, ["Sealed source JSON".into()]);
            }
            return;
        }
        let Some(index) = policy
            .documents
            .iter()
            .position(|doc| doc.record == args[0])
        else {
            report.reject("source", "Choose a record from the verified selection.");
            return;
        };
        let document = &policy.documents[index];
        let source = fields(document);
        let note = &self.annotations[index];
        match args[1].as_str() {
            "sample" => {
                let sample = &source["sample"].value;
                let row = report.row("Approved sample", [sample.clone()]);
                row.serialized = Some(sample.clone());
                row.copy_label = Some("Copy approved sample");
            }
            "body" | "json" => {
                report.row(
                    note.unit.label(),
                    [format!("[{},{})", note.start, note.end), note.note.clone()],
                );
                let body = &source["body"];
                show_span(
                    document,
                    body,
                    decoded_range(body, note.unit, note.start..note.end)
                        .expect("validated annotation"),
                    report,
                );
                let (label, value, copy_label) = if args[1] == "body" {
                    ("Sealed body", &body.value, "Copy original body")
                } else {
                    ("Sealed source JSON", &document.json, "Copy original JSON")
                };
                let row = report.row(label, [value.clone()]);
                row.serialized = Some(value.clone());
                row.copy_label = Some(copy_label);
            }
            _ => report.reject("source", "Choose body, json or sample."),
        }
    }

    pub(in crate::dossier) fn run(
        &self,
        dataset: &Dataset,
        command: Command,
        args: &[String],
        prior: Option<&Receipt>,
        snapshot: &str,
        report: &mut Report,
    ) -> Result<(), EngineError> {
        if !matches!(
            command,
            Command::Source
                | Command::MapSpan
                | Command::Patch
                | Command::ReviewPatches
                | Command::JsonCheck
                | Command::Surfaces
                | Command::Audit
        ) {
            return Err(EngineError::new(
                ErrorCode::InvalidProgram,
                "This operation is outside the publication patch exercise.",
            ));
        }
        let policy = self.validate(dataset)?;
        let Some(mut selection) =
            original(dataset, prior, snapshot)?.filter(|value| value.version == SELECTION_VERSION)
        else {
            report.reject(
                "selection",
                "Read the verified catalog selection before reviewing its sources.",
            );
            return Ok(());
        };
        match command {
            Command::Source => {
                self.inspect(policy, args, selection, report);
                return Ok(());
            }
            Command::JsonCheck => {
                super::check_json(Some(policy), report, &args[0]);
                return Ok(());
            }
            Command::MapSpan => {
                map(policy, args, report);
                return Ok(());
            }
            _ => {}
        }
        let staged = report.patches.clone().unwrap_or_default();
        let patches = &staged;
        if (report.patch_selection.as_deref() != Some(selection.digest.as_str())
            && !(patches.is_empty() && report.patch_selection.is_none()))
            || !valid_table(policy, patches)
        {
            report.reject("candidate", "The staged patches do not match this verified selection and its source boundaries.");
            if command == Command::ReviewPatches {
                report.patches = None;
                report.patch_selection = None;
            }
            return Ok(());
        }
        match command {
            Command::Patch => put(policy, args, patches.to_vec(), selection.digest, report),
            Command::ReviewPatches => {}
            Command::Surfaces => {
                let (view, _) = build(policy, &projection_options(policy, patches));
                report.row(
                    "Unfiled projection",
                    ["Derived from the current source patches".into()],
                );
                staged_rows(policy, patches, report);
                show_surface(report, &args[0], view);
            }
            Command::Audit => {
                let (view, findings) = build(policy, &projection_options(policy, patches));
                for &check in &super::CHECKS[2..] {
                    report.check(check, findings.iter().all(|finding| finding.check != check));
                }
                for finding in findings {
                    report.row(finding.check, [finding.text]);
                }
                if report.solved {
                    report.row(
                        "Public release approved",
                        [
                            format!(
                                "{} approved body ranges · {} public assets",
                                patches.len(),
                                view.assets.len()
                            ),
                            "Public samples preserved".into(),
                            view.approval(policy),
                        ],
                    );
                    report.row(
                        "Selection and policy",
                        [selection.digest.clone(), policy.version.clone()],
                    );
                    for asset in &view.assets {
                        report.row(
                            &asset.id,
                            [
                                asset.record.clone(),
                                asset.name.clone(),
                                asset.digest.clone(),
                            ],
                        );
                    }
                    selection.publication = Some(PublicationReview::Patched {
                        patches: report.patches.clone().unwrap_or_default(),
                        digest: view.seal(policy, &selection.digest),
                    });
                    report.handoff = Some(selection);
                    report.transition = Some(Transition::ReplaceWorkspace);
                }
            }
            _ => unreachable!("review command already handled"),
        }
        Ok(())
    }
}

fn map(policy: &Policy, args: &[String], report: &mut Report) {
    let Some(document) = policy.documents.iter().find(|doc| doc.record == args[0]) else {
        report.reject("source", "Choose a record from the verified selection.");
        return;
    };
    let (Some(unit), Some(range)) = (Unit::parse(&args[1]), decimal_range(&args[2])) else {
        report.reject(
            "source",
            "Use utf16, json or bytes and a decimal start-end range with start before end.",
        );
        return;
    };
    let source = fields(document);
    let body = &source["body"];
    match decoded_range(body, unit, range) {
        Ok(range) => show_span(document, body, range, report),
        Err(detail) => report.reject("source", detail),
    }
}

fn put(
    policy: &Policy,
    args: &[String],
    mut patches: Vec<Patch>,
    selection: String,
    report: &mut Report,
) {
    let Some(document) = policy.documents.iter().find(|doc| doc.record == args[0]) else {
        report.reject(
            "patch-range",
            "Choose a record from the verified selection.",
        );
        return;
    };
    let existing = patches.binary_search_by(|patch| patch.record.cmp(&document.record));
    if args[1] == "clear" {
        if let Ok(index) = existing {
            patches.remove(index);
            report.row("Patch cleared", [document.record.clone()]);
        } else {
            report.row("No patch to clear", [document.record.clone()]);
            staged_rows(policy, &patches, report);
            return;
        }
    } else {
        let (syntax, style) = args[1].split_once('/').unwrap_or((&args[1], "marker"));
        let style = match style {
            "marker" => Some(Style::Marker),
            "omit" => Some(Style::Omit),
            _ => None,
        };
        let coordinates = syntax
            .split_once(':')
            .and_then(|(unit, range)| Some((Unit::parse(unit)?, decimal_range(range)?)));
        let (Some((unit, range)), Some(style)) = (coordinates, style) else {
            report.reject("patch-range", "Use utf16, json or bytes followed by a decimal range and optional /marker or /omit, or clear.");
            return;
        };
        let source = fields(document);
        let body = &source["body"];
        let decoded = match decoded_range(body, unit, range) {
            Ok(range) => range,
            Err(detail) => {
                report.reject("patch-range", detail);
                return;
            }
        };
        let patch = Patch {
            record: document.record.clone(),
            start_byte: decoded.start,
            end_byte: decoded.end,
            style,
        };
        let changed = match existing {
            Ok(index) if patches[index] == patch => false,
            Ok(index) => {
                patches[index] = patch;
                true
            }
            Err(index) => {
                patches.insert(index, patch);
                true
            }
        };
        report.row(
            if changed {
                "Patch staged"
            } else {
                "Patch unchanged"
            },
            [document.record.clone(), style_name(style).into()],
        );
        show_span(document, body, decoded, report);
        if !changed {
            staged_rows(policy, &patches, report);
            return;
        }
    }
    staged_rows(policy, &patches, report);
    report.patches = Some(patches);
    report.patch_selection = Some(selection);
    report.transition = Some(Transition::ReplaceAndInvalidate);
}
