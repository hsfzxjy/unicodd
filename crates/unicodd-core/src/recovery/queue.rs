use super::*;

#[derive(Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Strategy {
    Title,
    Composite,
    Inclusive,
}

#[derive(Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Cursor {
    profile: String,
    revision: String,
    locale: SortLocale,
    strength: SortStrength,
    strategy: Strategy,
    page_size: usize,
    key: Vec<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    record: Option<String>,
}

pub(super) fn validate_cursors(data: &Dataset) -> Result<(), EngineError> {
    if data.cursors.len() > 16
        || !data.cursors.iter().all(|(id, cursor)| {
            identifier(id)
                && id != "start"
                && identifier(&cursor.profile)
                && identifier(&cursor.revision)
                && (1..=64).contains(&cursor.page_size)
                && cursor.key.len() <= 8192
                && if cursor.strategy == Strategy::Title {
                    cursor.record.is_none()
                } else {
                    cursor
                        .record
                        .as_ref()
                        .is_some_and(|id| data.appeals.iter().any(|a| a.id == *id))
                }
        })
    {
        return Err(invalid("Invalid queue cursor reference."));
    }
    Ok(())
}

pub(super) fn locale(text: &str) -> Result<SortLocale, EngineError> {
    option(text, 0, "en-US or sv-SE")
}

pub(super) fn strength(text: &str) -> Result<SortStrength, EngineError> {
    option(text, 1, "primary, secondary, or tertiary")
}

pub(super) fn replay(
    data: &Dataset,
    locale: SortLocale,
    strength: SortStrength,
    strategy: &str,
    size: &str,
    start: &str,
    report: &mut Report,
) -> Result<(), EngineError> {
    let strategy = option(strategy, 2, "title, composite, or inclusive")?;
    let size = number(size, 3, 64)?;
    let contract = Cursor {
        profile: COLLATION_PROFILE.into(),
        revision: data.revision.clone(),
        locale,
        strength,
        strategy,
        page_size: size,
        key: Vec::new(),
        record: None,
    };
    let collation = collator(locale, strength);
    let mut records: Vec<_> = data
        .appeals
        .iter()
        .map(|a| (sort_key(&collation, &a.title), a))
        .collect();
    // Stable ties retain snapshot order, but that order cannot make a title-only cursor unique.
    records.sort_by(|(left, a), (right, b)| {
        left.cmp(right).then_with(|| {
            if strategy == Strategy::Title {
                std::cmp::Ordering::Equal
            } else {
                a.id.cmp(&b.id)
            }
        })
    });
    let mut cursor = if start == "start" {
        None
    } else {
        let cursor = data
            .cursors
            .get(start)
            .cloned()
            .or_else(|| serde_json::from_str(start).ok())
            .ok_or_else(|| {
                bad_input(
                    "Enter start, a named cursor from the logs, or a replay cursor.",
                    4,
                )
            })?;
        let expected = Cursor {
            key: cursor.key.clone(),
            record: cursor.record.clone(),
            ..contract.clone()
        };
        let boundary_exists = records.iter().any(|(key, appeal)| {
            key == &cursor.key
                && match strategy {
                    Strategy::Title => cursor.record.is_none(),
                    _ => cursor.record.as_deref() == Some(appeal.id.as_str()),
                }
        });
        report.check("cursor-profile", cursor == expected && boundary_exists);
        if !report.solved {
            report.row("Active profile", [COLLATION_PROFILE, &data.revision]);
            return Ok(());
        }
        Some(cursor)
    };
    let mut visited = Vec::new();
    let mut seen = BTreeSet::new();
    // Each pass advances or observes a repeated record and stops. Never spin on a repeated cursor.
    for page in 1..=records.len() + 1 {
        let remaining = if let Some(cursor) = &cursor {
            records.partition_point(|(candidate, a)| match strategy {
                Strategy::Title => candidate <= &cursor.key,
                Strategy::Composite => {
                    (candidate, Some(&a.id)) <= (&cursor.key, cursor.record.as_ref())
                }
                Strategy::Inclusive => {
                    (candidate, Some(&a.id)) < (&cursor.key, cursor.record.as_ref())
                }
            })
        } else {
            0
        };
        let records = &records[remaining..records.len().min(remaining + size)];
        let Some((key, last)) = records.last() else {
            break;
        };
        cursor = Some(Cursor {
            key: key.clone(),
            record: (strategy != Strategy::Title).then(|| last.id.clone()),
            ..contract.clone()
        });
        let row = report.row(format!("Page {page}"), records.iter().map(|(_, a)| &a.id));
        let title = escape_controls(&last.title);
        row.details.push(match strategy {
            Strategy::Title => format!("Resume after all titles tied with “{title}”"),
            Strategy::Composite => format!("Resume after “{title}” · {}", last.id),
            Strategy::Inclusive => format!("Resume at “{title}” · {}", last.id),
        });
        row.serialized = Some(serde_json::to_string(&cursor).expect("serializable cursor"));
        let mut repeat = false;
        for (_, record) in records {
            repeat |= !seen.insert(record.id.as_str());
            visited.push(record.id.clone());
        }
        if repeat {
            break;
        }
    }
    let missing: Vec<_> = records
        .iter()
        .filter(|(_, a)| !seen.contains(a.id.as_str()))
        .map(|(_, a)| &a.id)
        .collect();
    if !missing.is_empty() {
        report.row("Missing records", missing.iter().copied());
    }
    report.check("no-duplicates", visited.len() == seen.len());
    report.check("complete-traversal", missing.is_empty());
    report.check(
        "cursor-unique",
        strategy != Strategy::Title || records.windows(2).all(|pair| pair[0].0 != pair[1].0),
    );
    if report.solved {
        report.context.queue = visited;
    }
    Ok(())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct ResumeFixture {
    version: u32,
    snapshot: String,
    window: usize,
    printer_receipt: PrinterReceipt,
    title_checkpoint: TitleCheckpoint,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct PrinterReceipt {
    printer_batch: String,
    acknowledged_rows: usize,
    intake_registration: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct TitleCheckpoint {
    profile: String,
    locale: SortLocale,
    strength: SortStrength,
    key: Vec<u8>,
}

#[derive(Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct ResumeCursor {
    snapshot: String,
    profile: String,
    locale: SortLocale,
    strength: SortStrength,
    window: usize,
    printer_batch: String,
    key: Vec<u8>,
    after_id: String,
}

#[derive(Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(super) struct ResumeProof {
    cursor: ResumeCursor,
    visited: Vec<String>,
}

struct QueueRow<'a> {
    key: Vec<u8>,
    appeal: &'a Appeal,
}

impl ResumeFixture {
    pub(super) fn validate(&self, data: &Dataset) -> Result<(), EngineError> {
        let receipt = &self.printer_receipt;
        let checkpoint = &self.title_checkpoint;
        if self.version != VERSION
            || self.snapshot != data.revision
            || !identifier(&receipt.printer_batch)
            || receipt.acknowledged_rows != 1
            || self.window != 2
            || data.appeals.len() != 5
            || checkpoint.profile != COLLATION_PROFILE
            || checkpoint.locale != SortLocale::English
            || checkpoint.strength != SortStrength::Primary
        {
            return Err(invalid("The printer receipt and checkpoint must match the active snapshot, collation profile and window."));
        }
        let records = self.sorted(data);
        let anchor = &records[0];
        if anchor.appeal.diagnostic
            || receipt.intake_registration != anchor.appeal.registration
            || checkpoint.key != anchor.key
            || records
                .iter()
                .skip(1)
                .take(3)
                .any(|row| row.key != anchor.key)
            || records[4].key == anchor.key
        {
            return Err(invalid(
                "The title checkpoint and printer intake do not identify the durable queue prefix.",
            ));
        }
        Ok(())
    }

    fn sorted<'a>(&self, data: &'a Dataset) -> Vec<QueueRow<'a>> {
        let checkpoint = &self.title_checkpoint;
        let collation = collator(checkpoint.locale, checkpoint.strength);
        let mut rows: Vec<_> = data
            .appeals
            .iter()
            .map(|appeal| QueueRow {
                key: sort_key(&collation, &appeal.title),
                appeal,
            })
            .collect();
        rows.sort_by(|a, b| (&a.key, &a.appeal.id).cmp(&(&b.key, &b.appeal.id)));
        rows
    }

    fn cursor(&self, key: Vec<u8>, after_id: &str) -> ResumeCursor {
        ResumeCursor {
            snapshot: self.snapshot.clone(),
            profile: self.title_checkpoint.profile.clone(),
            locale: self.title_checkpoint.locale,
            strength: self.title_checkpoint.strength,
            window: self.window,
            printer_batch: self.printer_receipt.printer_batch.clone(),
            key,
            after_id: after_id.into(),
        }
    }

    fn prefix<'a>(&self, records: &'a [QueueRow]) -> &'a [QueueRow<'a>] {
        &records[..self.printer_receipt.acknowledged_rows]
    }

    fn expected_proof(&self, records: &[QueueRow]) -> ResumeProof {
        let anchor = &records[self.printer_receipt.acknowledged_rows - 1];
        ResumeProof {
            cursor: self.cursor(anchor.key.clone(), &anchor.appeal.id),
            visited: records.iter().map(|row| row.appeal.id.clone()).collect(),
        }
    }

    fn write_pages(
        &self,
        records: &[QueueRow],
        cursor: &ResumeCursor,
        report: &mut Report,
    ) -> Vec<String> {
        let start = records
            .partition_point(|row| (&row.key, &row.appeal.id) <= (&cursor.key, &cursor.after_id));
        let prefix = self.prefix(records);
        report.row("Retained", prefix.iter().map(|row| &row.appeal.id));
        let mut visited: Vec<_> = prefix.iter().map(|row| row.appeal.id.clone()).collect();
        for (index, page) in records[start..].chunks(self.window).enumerate() {
            report.row(
                format!("Page {}", index + 1),
                page.iter().map(|row| &row.appeal.id),
            );
            visited.extend(page.iter().map(|row| row.appeal.id.clone()));
        }
        let durable = prefix.len();
        if start < durable {
            report.row(
                "Repeated printer rows",
                records[start..durable].iter().map(|row| &row.appeal.id),
            );
        } else if start > durable {
            report.row(
                "Skipped rows",
                records[durable..start].iter().map(|row| &row.appeal.id),
            );
        }
        let unique = visited.iter().collect::<BTreeSet<_>>().len();
        report.row(
            "End of batch",
            [
                format!("{unique} of {}", records.len()),
                if unique < visited.len() {
                    "repeats"
                } else {
                    "no repeats"
                }
                .into(),
            ],
        );
        visited
    }

    fn view(&self, records: &[QueueRow], proof: Option<&ResumeProof>, report: &mut Report) {
        let receipt = &self.printer_receipt;
        report.row(
            format!("Printer {}", receipt.printer_batch),
            [
                format!("acknowledged intake {}", receipt.intake_registration),
                "1 row durable".into(),
            ],
        );
        report.row(
            "Active checkpoint",
            [&self.snapshot, &self.title_checkpoint.profile],
        );
        report.row(
            "Resume settings",
            [
                "en-US / primary".into(),
                format!("{} rows per response", self.window),
            ],
        );
        report.row("Retained title key", [key_hex(&self.title_checkpoint.key)]);
        let next = records.partition_point(|row| row.key <= self.title_checkpoint.key);
        report.row(
            "Deployed bookmark would resume at",
            records[next..].iter().map(|row| &row.appeal.id),
        );
        report.row(
            "Skipped by deployed bookmark",
            records[self.prefix(records).len()..next]
                .iter()
                .map(|row| &row.appeal.id),
        );
        if let Some(proof) = proof {
            self.write_pages(records, &proof.cursor, report);
        }
    }

    fn resume(
        &self,
        data: &Dataset,
        records: &[QueueRow],
        title: &str,
        id: &str,
        report: &mut Report,
    ) -> Result<(), EngineError> {
        if title.is_empty() {
            return Err(bad_input("Enter a title witness from the snapshot.", 0));
        }
        if title.len() > 256 {
            return Err(bad_input("The title witness must fit 256 UTF-8 bytes.", 0));
        }
        if id.is_empty() {
            return Err(bad_input("Enter an exact appeal ID from the snapshot.", 1));
        }
        let checkpoint = &self.title_checkpoint;
        let key = sort_key(&collator(checkpoint.locale, checkpoint.strength), title);
        let cursor = self.cursor(key, id);
        let row = report.row(
            "Proposed boundary",
            [title.into(), id.into(), key_hex(&cursor.key)],
        );
        row.inspect.push(title.into());
        if let Some(old) = data.cursors.get(id) {
            report.row("Archived cursor profile", [&old.profile, &old.revision]);
        }
        report.check("cursor-profile", !data.cursors.contains_key(id));
        report.check("anchor-key", cursor.key == checkpoint.key);
        report.check(
            "anchor-provenance",
            records.iter().any(|row| {
                row.appeal.id == id
                    && row.key == cursor.key
                    && !row.appeal.diagnostic
                    && row.appeal.registration == self.printer_receipt.intake_registration
            }),
        );
        let visited = self.write_pages(records, &cursor, report);
        let proof = self.expected_proof(records);
        report.check("complete-traversal", visited == proof.visited);
        if report.solved {
            let row = report.row("Verified cursor", [&cursor.after_id, &cursor.printer_batch]);
            row.serialized = Some(serde_json::to_string(&cursor).expect("serializable cursor"));
            report.context = Context {
                queue: proof.visited.clone(),
                queue_resume: Some(proof),
                ..Context::default()
            };
            report.transition = Some(Transition::ReplaceWorkspace);
        }
        Ok(())
    }

    pub(super) fn run(
        &self,
        data: &Dataset,
        command: Operation,
        args: &[&str],
        staged: Option<&Handoff>,
        committed: Option<&Handoff>,
        report: &mut Report,
    ) -> Result<(), EngineError> {
        report.transition = Some(Transition::Unchanged);
        let records = self.sorted(data);
        let expected = self.expected_proof(&records);
        let traversed = report.context.queue_resume.as_ref() == Some(&expected);
        let checked_appeals = |handoff: Option<&Handoff>| match data.prior_evidence(handoff) {
            Some(Evidence::Appeals { records }) if data.valid_appeals(records) => handoff.cloned(),
            _ => None,
        };
        match (command, args) {
            (Operation::QueueView, []) => {
                self.view(&records, traversed.then_some(&expected), report)
            }
            (Operation::Resume, [title, id]) => self.resume(data, &records, title, id, report)?,
            (Operation::Recover, [a, b]) => {
                let ids = vec![a.to_string(), b.to_string()];
                report.check(
                    "replay-required",
                    traversed && report.context.queue == expected.visited,
                );
                report.check("authentic-appeals", data.valid_appeals(&ids));
                if report.solved {
                    for appeal in data.authentic_appeals() {
                        report.row(&appeal.id, [&appeal.registration]);
                    }
                    report.handoff = checked_appeals(committed)
                        .or_else(|| Some(data.handoff(Evidence::Appeals { records: ids })));
                    report.transition = Some(Transition::ReplaceWorkspace);
                } else {
                    for id in &ids {
                        let reason = if id.is_empty() {
                            continue;
                        } else if ids[0] == ids[1] {
                            "Choose two distinct appeals."
                        } else if data.authentic_appeals().any(|appeal| appeal.id == *id) {
                            continue;
                        } else if data.appeals.iter().any(|appeal| appeal.id == *id) {
                            "Migration control. No verified intake."
                        } else {
                            "No appeal with this ID in the snapshot."
                        };
                        report.row(id, [reason]);
                        if ids[0] == ids[1] {
                            break;
                        }
                    }
                }
            }
            (Operation::ReviewQueue, []) => {
                let filed = checked_appeals(committed);
                let handoff = if committed.is_some() {
                    filed.clone()
                } else {
                    checked_appeals(staged)
                };
                report.check("replay-required", filed.is_some() || traversed);
                report.check(
                    "authentic-appeals",
                    if committed.is_some() || staged.is_some() {
                        handoff.is_some()
                    } else {
                        true
                    },
                );
                if report.solved {
                    report.handoff = handoff;
                }
                report.context = if traversed {
                    Context {
                        queue: expected.visited.clone(),
                        queue_resume: Some(expected),
                        ..Context::default()
                    }
                } else {
                    Context::default()
                };
            }
            (
                Operation::QueueView
                | Operation::Resume
                | Operation::Recover
                | Operation::ReviewQueue,
                _,
            ) => {
                return Err(bad_input(
                    "Incorrect number of operation arguments.",
                    args.len(),
                ))
            }
            _ => {
                return Err(invalid(
                    "This operation is unavailable for the printer resume exercise.",
                ))
            }
        }
        Ok(())
    }
}

fn key_hex(key: &[u8]) -> String {
    key.iter()
        .map(|byte| format!("{byte:02X}"))
        .collect::<Vec<_>>()
        .join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn retains_the_pinned_checkpoint_and_distinct_row_order() {
        let data: Dataset = serde_json::from_str(include_str!(
            "../../../../public/content/recovery/8c2f.json"
        ))
        .unwrap();
        let exercise: Exercise = serde_json::from_str(include_str!(
            "../../../../public/content/scenarios/004-the-backlog/exercise.json"
        ))
        .unwrap();
        let Exercise::QueueResume(fixture) = exercise else {
            panic!("expected a printer fixture")
        };
        fixture.validate(&data).unwrap();
        let records = fixture.sorted(&data);
        let proof = fixture.expected_proof(&records);
        let keys: Vec<_> = records.iter().map(|row| row.key.clone()).collect();
        let retained_key = [43, 81, 51, 77, 79, 81, 43, 65, 65, 69, 59, 69, 55];
        assert!(keys[..4].iter().all(|key| key.as_slice() == retained_key));
        assert_eq!(keys[4], [43, 81, 63, 71, 67, 79, 81]);
        assert_eq!(
            proof.visited,
            ["AP-1842", "AP-2917", "AP-T001", "AP-T002", "AP-T003"]
        );
        for (locale, strength) in [
            (SortLocale::Swedish, SortStrength::Primary),
            (SortLocale::English, SortStrength::Tertiary),
        ] {
            let collator = collator(locale, strength);
            assert_ne!(
                sort_key(&collator, &records[0].appeal.title),
                sort_key(&collator, &records[1].appeal.title)
            );
            assert_eq!(
                sort_key(&collator, &records[0].appeal.title),
                sort_key(&collator, &records[2].appeal.title)
            );
        }
    }
}
