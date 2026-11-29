use super::*;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct Sample {
    id: String,
    prefix: String,
    text: String,
    suffix: String,
    minimum_clusters: usize,
    capacity: usize,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Units {
    Utf16,
    Scalar,
    Grapheme,
}

#[derive(Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
enum Bidi {
    Raw,
    Isolate,
    IsolateFirst,
}

#[derive(Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Controls {
    Raw,
    Escape,
    Reject,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Options {
    units: Units,
    count: usize,
    bidi: Bidi,
    controls: Controls,
}

impl Options {
    pub(super) fn parse(
        units: &str,
        count: &str,
        bidi: &str,
        controls: &str,
    ) -> Result<Self, EngineError> {
        Ok(Self {
            units: option(units, 0, "utf16, scalar, or grapheme")?,
            count: number(count, 1, 64)?,
            bidi: option(bidi, 2, "raw, isolate, or isolate-first")?,
            controls: option(controls, 3, "raw, escape, or reject")?,
        })
    }
}

pub(super) fn validate_samples(samples: &[Sample]) -> Result<(), EngineError> {
    if samples.is_empty()
        || samples.len() > 32
        || !distinct(samples.iter().map(|s| s.id.as_str()))
        || !samples.iter().all(|s| {
            identifier(&s.id)
                && !s.prefix.is_empty()
                && !s.suffix.is_empty()
                && s.prefix.len() + s.suffix.len() <= 256
                && [&s.prefix, &s.suffix]
                    .into_iter()
                    .all(|text| text.is_ascii() && !text.chars().any(is_formatting_control))
                && s.text.len() <= 1024
                && (1..=grapheme_count(&s.text)).contains(&s.minimum_clusters)
                && (1..=2048).contains(&s.capacity)
        })
    {
        return Err(invalid(
            "Invalid audit sample, cluster minimum, or byte limit.",
        ));
    }
    Ok(())
}

fn truncation(
    text: &str,
    units: Units,
    count: usize,
) -> Result<String, std::string::FromUtf16Error> {
    match units {
        Units::Utf16 => String::from_utf16(&text.encode_utf16().take(count).collect::<Vec<_>>()),
        Units::Scalar => Ok(text.chars().take(count).collect()),
        Units::Grapheme => Ok(truncate_graphemes(text, count).into()),
    }
}

pub(super) fn preview(samples: &[Sample], options: Options, report: &mut Report, verbose: bool) {
    let mut valid_encoding = true;
    let mut intact = true;
    let mut within_capacity = true;
    let mut isolated = true;
    let mut safe_controls = true;
    for sample in samples {
        let wrapped = isolate(&sample.text);
        let source = if options.bidi == Bidi::IsolateFirst {
            &wrapped
        } else {
            &sample.text
        };
        let Ok(truncated) = truncation(source, options.units, options.count) else {
            valid_encoding = false;
            report.row(&sample.id, ["UTF-16 cut left an unpaired surrogate"]);
            continue;
        };
        let display = if options.bidi == Bidi::IsolateFirst {
            truncated
                .trim_start_matches('\u{2068}')
                .trim_end_matches('\u{2069}')
        } else {
            &truncated
        };
        // Check the boundary against the original field, before any display escaping.
        let boundary = sample.text.starts_with(display)
            && grapheme_boundaries(&sample.text).any(|offset| offset == display.len());
        let enough = grapheme_count(display) >= sample.minimum_clusters;
        let controls = sample.text.chars().any(is_formatting_control);
        let allowed = !controls || options.controls == Controls::Escape;
        let rendered = if options.controls == Controls::Escape {
            escape_controls(display)
        } else {
            display.into()
        };
        let field = match options.bidi {
            Bidi::Raw => rendered.clone(),
            Bidi::Isolate => isolate(&rendered),
            Bidi::IsolateFirst => truncated.clone(),
        };
        let positioned = field_stays_between(&sample.prefix, &field, &sample.suffix);
        let safe_order = positioned && field == isolate(&rendered);
        let line = format!("{}{field}{}", sample.prefix, sample.suffix);
        let fits = line.len() <= sample.capacity;
        intact &= boundary && enough;
        within_capacity &= fits;
        isolated &= safe_order;
        safe_controls &= allowed;
        let mut notes = vec![format!("{}/{} UTF-8 bytes", line.len(), sample.capacity)];
        if !boundary {
            notes.push("cut inside a grapheme cluster".into());
        }
        if !enough {
            notes.push(format!(
                "requires {} complete clusters",
                sample.minimum_clusters
            ));
        }
        if !positioned {
            notes.push("field crosses a fixed label or number".into());
        }
        if options.bidi == Bidi::IsolateFirst {
            notes.push("isolation applied before truncation".into());
        }
        if controls {
            notes.push(
                match options.controls {
                    Controls::Escape => "explicit formatting escaped",
                    Controls::Reject => "field rejected by control policy",
                    Controls::Raw => "explicit formatting left active",
                }
                .into(),
            );
        }
        let passed = boundary && enough && safe_order && fits && allowed;
        if verbose || !passed {
            if options.controls != Controls::Reject || !controls {
                let row = report.row(&sample.id, [&sample.prefix, &rendered, &sample.suffix]);
                row.audit = true;
                row.details = notes;
                if passed {
                    row.serialized = Some(line);
                }
            } else {
                report.row(&sample.id, notes);
            }
        }
    }
    report.check("valid-encoding", valid_encoding);
    report.check("grapheme-boundary", intact);
    report.check("byte-capacity", within_capacity);
    report.check("bidi-isolation", isolated);
    report.check("formatting-controls", safe_controls);
}

pub(super) const LAYOUT_CHECKS: &[&str] = &["layout", "reference-retained"];

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct LayoutFixture {
    version: u32,
    probe_registration: String,
    override_reference: String,
    live_capacity: usize,
    rollback_revision: String,
}

#[derive(Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "UPPERCASE")]
enum Alias {
    Case,
    Id,
    Label,
    Txt,
    State,
    St,
}

#[derive(PartialEq, Eq)]
enum FieldKind {
    Registration,
    Label,
    State,
}

impl Alias {
    fn kind(self) -> FieldKind {
        match self {
            Self::Case | Self::Id => FieldKind::Registration,
            Self::Label | Self::Txt => FieldKind::Label,
            Self::State | Self::St => FieldKind::State,
        }
    }

    fn name(self) -> &'static str {
        match self {
            Self::Case => "CASE",
            Self::Id => "ID",
            Self::Label => "LABEL",
            Self::Txt => "TXT",
            Self::State => "STATE",
            Self::St => "ST",
        }
    }
}

#[derive(Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum CutUnit {
    Utf16,
    Scalar,
    Egc,
}

impl CutUnit {
    fn units(self) -> Units {
        match self {
            Self::Utf16 => Units::Utf16,
            Self::Scalar => Units::Scalar,
            Self::Egc => Units::Grapheme,
        }
    }
}

#[derive(Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
struct Cut {
    unit: CutUnit,
    count: usize,
}

#[derive(Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Isolation {
    All,
    Rtl,
    None,
}

#[derive(Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Notation {
    Uplus,
    Braced,
    Raw,
}

#[derive(Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(super) struct Recipe {
    layout: [Alias; 3],
    cut: Cut,
    isolation: Isolation,
    notation: Notation,
}

impl Recipe {
    pub(super) fn parse(
        [layout, cut, isolation, notation]: [&str; 4],
    ) -> Result<Self, EngineError> {
        let bad_layout = || {
            bad_input(
                "Enter one registration, label and state alias, separated by commas.",
                0,
            )
        };
        let pieces: Vec<_> = layout.split(',').map(str::trim_ascii).collect();
        let [first, second, third] = pieces.as_slice() else {
            return Err(bad_layout());
        };
        let alias = |value: &str| option(value, 0, "CASE, ID, LABEL, TXT, STATE, or ST");
        let bad_cut = || {
            bad_input(
                "Use utf16:N, scalar:N, or egc:N with a decimal count from 1 to 64.",
                1,
            )
        };
        let (unit, count) = cut.split_once(':').ok_or_else(bad_cut)?;
        let recipe = Self {
            layout: [alias(first)?, alias(second)?, alias(third)?],
            cut: Cut {
                unit: option(unit, 1, "utf16, scalar, or egc")?,
                count: count
                    .parse()
                    .ok()
                    .filter(|n| count.bytes().all(|c| c.is_ascii_digit()) && (1..=64).contains(n))
                    .ok_or_else(bad_cut)?,
            },
            isolation: option(isolation, 2, "all, rtl, or none")?,
            notation: option(notation, 3, "uplus, braced, or raw")?,
        };
        if !recipe.valid() {
            return Err(bad_layout());
        }
        Ok(recipe)
    }

    pub(super) fn valid(self) -> bool {
        (1..=64).contains(&self.cut.count)
            && [FieldKind::Registration, FieldKind::Label, FieldKind::State]
                .into_iter()
                .all(|kind| self.layout.iter().any(|field| field.kind() == kind))
    }
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct LayoutWork {
    pub(super) recipe: Recipe,
    pub(super) dry_run: Option<String>,
}

#[derive(Clone, Deserialize, Serialize, PartialEq, Eq)]
pub(super) struct PrintReceipt {
    version: u32,
    #[serde(flatten)]
    pub(super) recipe: Recipe,
    lines: [String; 2],
    digest: String,
}

struct Line<'a> {
    id: &'a str,
    registration: &'a str,
    source: &'a str,
    min_clusters: usize,
    reference: Option<&'a str>,
    capacity: usize,
    live: bool,
}

#[derive(Clone, Copy)]
pub(super) enum Detail {
    Preview,
    Verify,
    Silent,
}

impl LayoutFixture {
    pub(super) fn validate(&self, data: &Dataset) -> Result<(), EngineError> {
        let registration = |id: &str| id.len() == 7 && id.bytes().all(|c| c.is_ascii_digit());
        if self.version != VERSION
            || !identifier(&self.rollback_revision)
            || self.live_capacity != 48
            || !registration(&self.probe_registration)
            || !data
                .registrations
                .iter()
                .any(|r| r.id == self.probe_registration)
            || !data.registrations.iter().all(|r| registration(&r.id))
            || data.archive.is_none()
            || self.override_reference != "12"
            || data.audit_samples.len() != 4
            || ![("accent", 41), ("zwj", 48), ("rtl", 64), ("override", 55)]
                .into_iter()
                .all(|(id, capacity)| {
                    data.audit_samples.iter().any(|s| {
                        s.id == id
                            && s.capacity == capacity
                            && s.minimum_clusters == 4
                            && (id != "override"
                                || s.text.ends_with(&self.override_reference)
                                    && s.text.contains('\u{202E}'))
                    })
                })
        {
            return Err(invalid(
                "The spool profile must match the four probes, live capacity and rollback scope.",
            ));
        }
        Ok(())
    }

    pub(super) fn audit(
        &self,
        data: &Dataset,
        recipe: Recipe,
        identities: &[RestoredIdentity],
        detail: Detail,
        report: &mut Report,
    ) -> Option<PrintReceipt> {
        report.check("layout", recipe.valid());
        if !recipe.valid() {
            return None;
        }
        let probes = data.audit_samples.iter().map(|sample| Line {
            id: &sample.id,
            registration: &self.probe_registration,
            source: &sample.text,
            min_clusters: sample.minimum_clusters,
            reference: (sample.id == "override").then_some(self.override_reference.as_str()),
            capacity: sample.capacity,
            live: false,
        });
        let live = identities.iter().map(|identity| Line {
            id: &identity.canonical,
            registration: &identity.canonical,
            source: &identity.name,
            min_clusters: grapheme_count(&identity.name),
            reference: None,
            capacity: self.live_capacity,
            live: true,
        });
        let mut checks = LineChecks::default();
        let mut line_bytes = Vec::new();
        let mut lines = Vec::new();
        for line in probes.chain(live) {
            let serialized = render_line(&line, recipe, detail, &mut checks, report);
            if let Some(serialized) = serialized {
                line_bytes.push(serialized.as_bytes().to_vec());
                if line.live {
                    lines.push(serialized);
                }
            }
        }
        for (id, passed) in checks.results() {
            report.check(id, passed);
        }
        if !report.solved {
            return None;
        }
        let lines = lines.try_into().ok()?;
        let bytes = serde_json::to_vec(&(
            VERSION,
            &data.incident,
            &data.revision,
            recipe,
            identities,
            &self.rollback_revision,
            line_bytes,
        ))
        .expect("serializable print seal input");
        Some(PrintReceipt {
            version: VERSION,
            recipe,
            lines,
            digest: archive::digest(&bytes),
        })
    }
}

#[derive(Default)]
struct LineChecks {
    invalid_encoding: bool,
    broken_clusters: bool,
    over_capacity: bool,
    unsafe_order: bool,
    unsafe_controls: bool,
    lost_reference: bool,
}

impl LineChecks {
    fn results(&self) -> [(&'static str, bool); 6] {
        [
            ("valid-encoding", !self.invalid_encoding),
            ("grapheme-boundary", !self.broken_clusters),
            ("reference-retained", !self.lost_reference),
            ("formatting-controls", !self.unsafe_controls),
            ("bidi-isolation", !self.unsafe_order),
            ("byte-capacity", !self.over_capacity),
        ]
    }
}

fn render_line(
    line: &Line,
    recipe: Recipe,
    detail: Detail,
    checks: &mut LineChecks,
    report: &mut Report,
) -> Option<String> {
    let Ok(prefix) = truncation(line.source, recipe.cut.unit.units(), recipe.cut.count) else {
        checks.invalid_encoding = true;
        if !matches!(detail, Detail::Silent) {
            report.row(line.id, ["UTF-16 cut left an unpaired surrogate"]);
        }
        return None;
    };
    let boundary = grapheme_boundaries(line.source).any(|offset| offset == prefix.len());
    let clusters = grapheme_count(&prefix);
    let enough = clusters >= line.min_clusters
        && !prefix.is_empty()
        && (!line.live || prefix == line.source);
    let omitted_controls = line.source[prefix.len()..]
        .chars()
        .any(is_formatting_control);
    let reference_retained = line
        .reference
        .is_none_or(|reference| prefix.ends_with(reference));
    let encoded = match recipe.notation {
        Notation::Uplus => escape_controls(&prefix),
        Notation::Braced => prefix
            .chars()
            .map(|c| {
                if is_formatting_control(c) {
                    format!("\\u{{{:04X}}}", c as u32)
                } else {
                    c.to_string()
                }
            })
            .collect(),
        Notation::Raw => prefix.clone(),
    };
    let safe_controls =
        !omitted_controls && !encoded.contains('|') && !encoded.chars().any(is_formatting_control);
    let rtl = needs_bidi_isolation(&encoded);
    let isolated =
        recipe.isolation == Isolation::All || (recipe.isolation == Isolation::Rtl && rtl);
    let field = if isolated {
        isolate(&encoded)
    } else {
        encoded.clone()
    };
    let label_index = recipe
        .layout
        .iter()
        .position(|alias| alias.kind() == FieldKind::Label)
        .expect("validated layout");
    let label_alias = recipe.layout[label_index];
    let raw_fields = recipe.layout.map(|alias| {
        format!(
            "{}={}",
            alias.name(),
            match alias.kind() {
                FieldKind::Registration => line.registration,
                FieldKind::Label => &field,
                FieldKind::State => "APPROVED",
            }
        )
    });
    let serialized = raw_fields.join("|");
    let label_at = raw_fields[..label_index]
        .iter()
        .map(|value| value.len() + 1)
        .sum::<usize>()
        + label_alias.name().len()
        + 1;
    let safe_order = (!rtl || isolated)
        && field_stays_between(
            &serialized[..label_at],
            &field,
            &serialized[label_at + field.len()..],
        );
    let fits = serialized.len() <= line.capacity;
    checks.broken_clusters |= !boundary || !enough;
    checks.lost_reference |= !reference_retained || omitted_controls;
    checks.unsafe_controls |= !safe_controls;
    checks.unsafe_order |= !safe_order;
    checks.over_capacity |= !fits;
    let pass = boundary && enough && reference_retained && safe_controls && safe_order && fits;
    if matches!(detail, Detail::Preview) || (!pass && !matches!(detail, Detail::Silent)) {
        let shown = recipe.layout.map(|alias| {
            format!(
                "{}={}",
                alias.name(),
                match alias.kind() {
                    FieldKind::Registration => line.registration.to_owned(),
                    FieldKind::Label => escape_controls(&encoded),
                    FieldKind::State => "APPROVED".into(),
                }
            )
        });
        let row = report.row(line.id, shown);
        row.audit = true;
        row.inspect.push(prefix.clone());
        row.details = vec![
            format!("{}/{} UTF-8 bytes", serialized.len(), line.capacity),
            format!(
                "{} UTF-16 units · {} scalars · {clusters} clusters kept",
                prefix.encode_utf16().count(),
                prefix.chars().count()
            ),
            format!(
                "{} {}",
                label_alias.name(),
                if isolated { "isolated" } else { "unwrapped" }
            ),
        ];
        if boundary {
            row.details.push("Original cluster boundary".into());
        }
        for (failed, note) in [
            (!boundary, "Cut inside a grapheme cluster"),
            (!enough, "Required label text missing"),
            (!reference_retained, "Required reference digits missing"),
            (omitted_controls, "Cut omitted a source control"),
            (
                !safe_controls && !omitted_controls,
                "Label contains an active control or delimiter",
            ),
            (!safe_order, "Unsafe visual field order"),
        ] {
            if failed {
                row.details.push(note.into());
            }
        }
        if prefix != encoded {
            row.details.push("Source controls escaped".into());
        }
        if pass {
            row.serialized = Some(serialized.clone());
        }
    } else if matches!(detail, Detail::Verify) {
        report.row(
            line.id,
            [format!(
                "{}/{} UTF-8 bytes",
                serialized.len(),
                line.capacity
            )],
        );
    }
    pass.then_some(serialized)
}

impl PrintReceipt {
    pub(super) fn seal(&self) -> &str {
        &self.digest
    }

    pub(super) fn rows(&self, identities: &[RestoredIdentity], report: &mut Report) {
        for (line, identity) in self.lines.iter().zip(identities) {
            let row = report.row(
                format!("Printout {}", identity.canonical),
                line.split('|')
                    .map(|field| field.replace(['\u{2068}', '\u{2069}'], "")),
            );
            row.details.push(format!("{} UTF-8 bytes", line.len()));
            row.audit = true;
            row.serialized = Some(line.clone());
            row.inspect.push(identity.name.clone());
        }
    }
}

#[cfg(test)]
mod layout_tests {
    use super::*;

    #[test]
    fn measures_the_serialized_bidi_fields_and_exact_control_escape() {
        let line = |source, capacity, reference| Line {
            id: "probe",
            registration: "0002917",
            source,
            min_clusters: 4,
            reference,
            capacity,
            live: false,
        };
        for (args, source, capacity, reference, expected) in [
            (
                ["ID,TXT,ST", "egc:5", "all", "uplus"],
                "abc👩‍💻!",
                48,
                None,
                "ID=0002917|TXT=\u{2068}abc👩‍💻!\u{2069}|ST=APPROVED",
            ),
            (
                ["LABEL,ST,CASE", "egc:6", "rtl", "braced"],
                "تمت الموافقة 0001842",
                48,
                None,
                "LABEL=\u{2068}تمت ال\u{2069}|ST=APPROVED|CASE=0002917",
            ),
            (
                ["LABEL,ST,CASE", "egc:6", "rtl", "braced"],
                "ok\u{202E}12",
                43,
                Some("12"),
                "LABEL=ok\\u{202E}12|ST=APPROVED|CASE=0002917",
            ),
        ] {
            let recipe = Recipe::parse(args).unwrap();
            let mut report = Report::new(Context::default(), Operation::Preview);
            let rendered = render_line(
                &line(source, capacity, reference),
                recipe,
                Detail::Preview,
                &mut LineChecks::default(),
                &mut report,
            )
            .unwrap();
            assert_eq!(rendered, expected);
            assert_eq!(rendered.len(), capacity);
        }
        for input in ["test|", "test\n"] {
            let recipe = Recipe::parse(["ID,TXT,ST", "egc:5", "none", "raw"]).unwrap();
            let mut report = Report::new(Context::default(), Operation::Preview);
            let mut checks = LineChecks::default();
            assert!(render_line(
                &line(input, 64, None),
                recipe,
                Detail::Preview,
                &mut checks,
                &mut report
            )
            .is_none());
            assert!(checks.unsafe_controls);
            assert!(report.rows[0].serialized.is_none());
        }
    }
}
