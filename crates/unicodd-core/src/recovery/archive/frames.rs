use std::collections::BTreeSet;
use std::str::Utf8Error;

use serde::{Deserialize, Serialize};

use super::{
    bad_input, digest, inspect_non_ascii, invalid, normalize, number, option, Archive, Dataset,
    Dispatch, EngineError, Evidence, Form, Ingestion, Operation, Report, Source,
};
use crate::recovery::{Context, Handoff, Transition, VERSION};

const MAX_CAPTURE: usize = 4096;
const MAX_FRAME: usize = 256;
const MAX_MARKS: usize = 24;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(in crate::recovery) struct FrameExercise {
    version: u32,
    capture_digest: String,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(in crate::recovery) struct FrameRecovery {
    incident: String,
    capture_digest: String,
    intervals: Vec<Interval>,
    cursor: usize,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
struct Interval {
    prefix: usize,
    end: usize,
}

#[derive(Deserialize)]
#[serde(untagged, deny_unknown_fields)]
pub(super) enum FrameSpec {
    Ack { ack: String },
    Raw { raw: Vec<u8> },
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct Frame {
    offset: usize,
    payload: Vec<u8>,
    digest: String,
    disposition: Disposition,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
enum Disposition {
    Accepted {
        receipt: String,
        registration: String,
        owner: String,
        #[serde(rename = "sourceDigest")]
        source_digest: String,
    },
    Quarantined {
        offset: usize,
        length: usize,
    },
    Heartbeat,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(in crate::recovery) struct HexRow {
    offset: usize,
    bytes: Vec<u8>,
    chunk_start: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    highlight: Option<[usize; 2]>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub(super) decimal_offsets: bool,
}

pub(super) fn ack(source: &Source) -> String {
    format!("ACK|{}|{}", source.id, source.ack_marker)
}

pub(super) fn capture(archive: &Archive, sources: &[Source]) -> Option<Vec<u8>> {
    let mut wire = Vec::new();
    let mut seen = BTreeSet::new();
    for frame in &archive.frames {
        let encoded;
        let bytes = match frame {
            FrameSpec::Ack { ack: id } => {
                let source = sources.iter().find(|source| &source.id == id)?;
                if !seen.insert(id) {
                    return None;
                }
                encoded = ack(source);
                if digest(encoded.as_bytes()) != source.ack_digest {
                    return None;
                }
                encoded.as_bytes()
            }
            FrameSpec::Raw { raw } => {
                if !raw.is_empty() && std::str::from_utf8(raw).is_ok() {
                    return None;
                }
                raw
            }
        };
        if bytes.len() > MAX_FRAME || wire.len() + 2 + bytes.len() > MAX_CAPTURE {
            return None;
        }
        wire.extend((bytes.len() as u16).to_be_bytes());
        wire.extend(bytes);
    }
    (seen.len() == sources.len()).then_some(wire)
}

pub(super) fn valid_edges(edges: &[usize], len: usize) -> bool {
    edges.len() <= 128
        && edges.iter().all(|edge| (1..len).contains(edge))
        && edges.windows(2).all(|pair| pair[0] < pair[1])
}

fn offset(input: &str, index: usize) -> Result<usize, EngineError> {
    let parsed = match input.strip_prefix("0x") {
        Some(hex) => usize::from_str_radix(hex, 16),
        None => input.parse(),
    };
    parsed
        .ok()
        .filter(|value| *value < MAX_CAPTURE)
        .ok_or_else(|| bad_input("Enter a byte offset in decimal or with a 0x prefix.", index))
}

pub(super) fn show_capture(
    archive: &Archive,
    dispatch: &Dispatch,
    start: &str,
    count: &str,
    report: &mut Report,
) -> Result<(), EngineError> {
    let start = offset(start, 0)?;
    let count = number(count, 1, 128)?;
    if start >= dispatch.capture.len() {
        report.row(
            "Capture EOF",
            [format!("{} bytes received", dispatch.capture.len())],
        );
        report.check("capture-range", false);
        return Ok(());
    }
    report.check("capture-range", true);
    let end = (start + count).min(dispatch.capture.len());
    let mut from = start;
    for edge in archive
        .chunk_edges
        .iter()
        .copied()
        .filter(|edge| (start + 1..end).contains(edge))
        .chain([end])
    {
        hexdump(
            report,
            from,
            &dispatch.capture[from..edge],
            from == 0 || archive.chunk_edges.contains(&from),
            None,
        );
        from = edge;
    }
    report.row(
        "Capture range",
        [format!(
            "{start}..{end} of {} bytes · network received",
            dispatch.capture.len()
        )],
    );
    Ok(())
}

fn hexdump(
    report: &mut Report,
    offset: usize,
    bytes: &[u8],
    chunk_start: bool,
    highlight: Option<[usize; 2]>,
) {
    for (line, bytes) in bytes.chunks(12).enumerate() {
        let offset = offset + line * 12;
        report
            .row(format!("{offset:04X}"), std::iter::empty::<&str>())
            .hex = Some(HexRow {
            offset,
            bytes: bytes.to_vec(),
            chunk_start: chunk_start && line == 0,
            highlight,
            decimal_offsets: false,
        });
    }
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Framing {
    Be,
    Le,
    Scalars,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Decoder {
    Strict,
    Chunks,
    Replacement,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Errors {
    Quarantine,
    Stop,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Integrity {
    Raw,
    Nfc,
}

struct Options {
    framing: Framing,
    decoder: Decoder,
    errors: Errors,
    integrity: Integrity,
}

impl Options {
    const REFERENCE: Self = Self {
        framing: Framing::Be,
        decoder: Decoder::Strict,
        errors: Errors::Quarantine,
        integrity: Integrity::Raw,
    };

    fn parse(args: [&str; 4]) -> Result<Self, EngineError> {
        Ok(Self {
            framing: option(args[0], 0, "be, le, or scalars")?,
            decoder: option(args[1], 1, "strict, chunks, or replacement")?,
            errors: option(args[2], 2, "quarantine or stop")?,
            integrity: option(args[3], 3, "raw or nfc")?,
        })
    }
}

struct Framer {
    pending: Vec<u8>,
    position: usize,
    framing: Framing,
}

impl Framer {
    fn new(framing: Framing) -> Self {
        Self {
            pending: Vec::new(),
            position: 0,
            framing,
        }
    }

    fn next(&mut self) -> Result<Option<(usize, Vec<u8>)>, usize> {
        let Some(prefix) = self.pending.get(..2) else {
            return Ok(None);
        };
        let prefix = [prefix[0], prefix[1]];
        let length = match self.framing {
            Framing::Le => u16::from_le_bytes(prefix),
            _ => u16::from_be_bytes(prefix),
        } as usize;
        if length > MAX_FRAME {
            return Err(length);
        }
        let size = if matches!(self.framing, Framing::Scalars) && length != 0 {
            let payload = &self.pending[2..];
            let text = std::str::from_utf8(payload).unwrap_or_else(|error| {
                std::str::from_utf8(&payload[..error.valid_up_to()]).expect("valid prefix")
            });
            let Some((index, last)) = text.char_indices().nth(length - 1) else {
                return Ok(None);
            };
            index + last.len_utf8()
        } else {
            length
        };
        let Some(payload) = self.pending.get(2..2 + size) else {
            return Ok(None);
        };
        let payload = payload.to_vec();
        let offset = self.position;
        self.pending.drain(..2 + size);
        self.position += 2 + size;
        Ok(Some((offset, payload)))
    }
}

fn chunks(capture: &[u8], edges: &[usize], decoder: Decoder, report: &mut Report) -> Vec<Vec<u8>> {
    let mut start = 0;
    let mut chunks = Vec::new();
    for end in edges.iter().copied().chain([capture.len()]) {
        let raw = &capture[start..end];
        let decoded = if matches!(decoder, Decoder::Chunks) {
            if let Err(error) = std::str::from_utf8(raw) {
                report.row(
                    "Chunk decoding changed bytes",
                    [format!(
                        "chunk {start}..{end} · first invalid byte {}",
                        start + error.valid_up_to()
                    )],
                );
            }
            String::from_utf8_lossy(raw).into_owned().into_bytes()
        } else {
            raw.to_vec()
        };
        chunks.push(decoded);
        start = end;
    }
    if matches!(decoder, Decoder::Chunks) {
        report.check("authoritative-bytes", false);
    }
    chunks
}

fn error_span(error: Utf8Error, start: usize, len: usize) -> [usize; 2] {
    let valid = error.valid_up_to();
    [
        start + valid,
        start + valid + error.error_len().unwrap_or(len - valid),
    ]
}

fn consumed(records: &[Frame]) -> usize {
    records
        .last()
        .map_or(0, |frame| frame.offset + 2 + frame.payload.len())
}

fn decimal_offset(text: &str, index: usize) -> Result<usize, EngineError> {
    if text.is_empty() || !text.bytes().all(|byte| byte.is_ascii_digit()) {
        return Err(bad_input("Enter a decimal byte offset.", index));
    }
    text.parse()
        .ok()
        .filter(|offset| *offset <= MAX_CAPTURE)
        .ok_or_else(|| bad_input("The byte offset exceeds the capture limit.", index))
}

fn payload_at(capture: &[u8], prefix: usize) -> Option<&[u8]> {
    let bytes = capture.get(prefix..)?;
    let length = u16::from_be_bytes(*bytes.first_chunk::<2>()?) as usize;
    if length > MAX_FRAME {
        return None;
    }
    bytes.get(2..2 + length)
}

fn invalid_frame_at(capture: &[u8], prefix: usize) -> Option<&[u8]> {
    let mut cursor = 0;
    while cursor < prefix {
        cursor += 2 + payload_at(capture, cursor)?.len();
    }
    if cursor != prefix {
        return None;
    }
    let payload = payload_at(capture, cursor)?;
    std::str::from_utf8(payload).is_err().then_some(payload)
}

fn frame_check(capture: &[u8], prefix: usize, report: &mut Report) {
    let bytes = capture.get(prefix..);
    report.check("frame-offset", bytes.is_some());
    let Some(bytes) = bytes else {
        report.row("Capture EOF", [format!("{} bytes received", capture.len())]);
        return;
    };
    hexdump(report, prefix, &bytes[..bytes.len().min(2)], false, None);
    let Some(header) = bytes.first_chunk::<2>() else {
        report.row(
            "Incomplete length prefix",
            [format!(
                "{} of 2 bytes available at prefix {prefix}",
                bytes.len()
            )],
        );
        return;
    };
    let length = u16::from_be_bytes(*header) as usize;
    let available = bytes.len() - 2;
    report.row(
        "Frame length",
        [format!(
            "{length} payload bytes · {available} bytes available after the prefix"
        )],
    );
    if length > MAX_FRAME {
        report.row(
            "Oversized frame",
            [format!("Maximum payload is {MAX_FRAME} bytes")],
        );
        return;
    }
    let Some(payload) = bytes.get(2..2 + length) else {
        report.row(
            "Incomplete payload",
            [format!("{available} of {length} declared bytes available")],
        );
        return;
    };
    report.row("Payload SHA-256", [digest(payload)]);
    let highlight = match std::str::from_utf8(payload) {
        Ok("") => {
            report.row("Heartbeat", ["zero-length frame"]);
            None
        }
        Ok(text) => {
            inspect_non_ascii(report.row("Strict UTF-8", [text]), text);
            None
        }
        Err(error) => {
            let [start, end] = error_span(error, prefix + 2, length);
            report.row("Invalid UTF-8", [format!("Original bytes [{start},{end})")]);
            Some([start, end])
        }
    };
    hexdump(report, prefix + 2, payload, false, highlight);
}

fn evaluate(
    dispatch: &Dispatch,
    options: &Options,
    edges: &[usize],
    marks: Option<&[Interval]>,
    report: &mut Report,
) -> Result<Vec<Frame>, EngineError> {
    let mut framer = Framer::new(options.framing);
    let mut records = Vec::new();
    let mut complete = true;
    let mut imported = BTreeSet::new();
    let mut authentic = true;
    let mut isolation = true;
    let mut used_marks = 0;
    if matches!(options.decoder, Decoder::Replacement) {
        report.check("authoritative-bytes", false);
    }
    let sources = &dispatch.release.outbox;
    let capture = chunks(&dispatch.capture, edges, options.decoder, report);
    'stream: for chunk in capture {
        framer.pending.extend(chunk);
        loop {
            let (offset, payload) = match framer.next() {
                Ok(Some(frame)) => frame,
                Ok(None) => break,
                Err(length) => {
                    report.row(
                        "Frame length rejected",
                        [format!(
                            "offset {} · {length} bytes exceeds {MAX_FRAME}",
                            framer.position
                        )],
                    );
                    complete = false;
                    break 'stream;
                }
            };
            let payload_offset = offset + 2;
            let hash = digest(&payload);
            let decoded = std::str::from_utf8(&payload);
            let marked = marks.is_some_and(|marks| {
                marks.contains(&Interval {
                    prefix: offset,
                    end: framer.position,
                })
            });
            let range = if marks.is_some() && (marked || decoded.is_ok()) {
                format!(
                    "prefix @{offset} · payload [{payload_offset},{}) · {} bytes",
                    framer.position,
                    payload.len()
                )
            } else {
                format!(
                    "prefix @{offset} · payload @{payload_offset} · {} bytes",
                    payload.len()
                )
            };
            report.row("Frame", [range, hash.clone()]);
            let mut highlight = None;
            let disposition = match decoded {
                Ok("") => {
                    report.row("Heartbeat", ["zero-length frame"]);
                    Disposition::Heartbeat
                }
                Ok(text) => {
                    inspect_non_ascii(report.row("UTF-8", [text]), text);
                    let evidence_hash = match options.integrity {
                        Integrity::Raw => hash.clone(),
                        Integrity::Nfc => digest(normalize(text, Form::NFC)?.as_bytes()),
                    };
                    if evidence_hash != hash {
                        report.row("Digest after NFC", [&evidence_hash]);
                    }
                    let source = sources.iter().find(|source| ack(source) == text);
                    if let Some(source) = source.filter(|source| {
                        source.ack_digest == evidence_hash
                            && hash == evidence_hash
                            && imported.insert(source.id.clone())
                    }) {
                        report.row(
                            "Verified ACK",
                            [&source.id, &source.registration, &source.owner],
                        );
                        if marks.is_some() {
                            report.row("Source receipt digest", [&source.digest]);
                        }
                        Disposition::Accepted {
                            receipt: source.id.clone(),
                            registration: source.registration.clone(),
                            owner: source.owner.clone(),
                            source_digest: source.digest.clone(),
                        }
                    } else {
                        report.row("ACK rejected", ["Original payload digest, receipt binding or single use did not match."]);
                        authentic = false;
                        break 'stream;
                    }
                }
                Err(error) => {
                    let [start, end] = error_span(error, payload_offset, payload.len());
                    highlight = Some([start, end]);
                    report.row(
                        "Invalid UTF-8",
                        [if marks.is_some() {
                            format!("Original bytes [{start},{end})")
                        } else {
                            format!(
                                "bytes {start}..{end} · frame resumes at {}",
                                framer.position
                            )
                        }],
                    );
                    if marks.is_some() {
                        if !marked {
                            report.row(
                                "Quarantine required",
                                [format!("Unmarked invalid frame at prefix {offset}")],
                            );
                            hexdump(report, payload_offset, &payload, false, highlight);
                            isolation = false;
                            break 'stream;
                        }
                        used_marks += 1;
                        report.row(
                            "Retained in quarantine",
                            [format!("Original frame [{offset},{})", framer.position)],
                        );
                    }
                    if matches!(options.decoder, Decoder::Replacement) {
                        report.row(
                            "Diagnostic replacement",
                            [String::from_utf8_lossy(&payload)],
                        );
                    }
                    Disposition::Quarantined {
                        offset: start,
                        length: end - start,
                    }
                }
            };
            hexdump(report, payload_offset, &payload, false, highlight);
            let malformed = matches!(disposition, Disposition::Quarantined { .. });
            records.push(Frame {
                offset,
                payload,
                digest: hash,
                disposition,
            });
            if malformed && matches!(options.errors, Errors::Stop) {
                report.row(
                    "Stopped at malformed frame",
                    ["Later frames have not been evaluated."],
                );
                isolation = false;
                break 'stream;
            }
        }
    }
    if complete
        && authentic
        && isolation
        && (framer.position != dispatch.capture.len() || !framer.pending.is_empty())
    {
        complete = false;
        report.row(
            "Incomplete at EOF",
            [format!(
                "offset {} · {} buffered bytes",
                framer.position,
                framer.pending.len()
            )],
        );
    }
    if let Some(marks) = marks {
        report.check("quarantine-span", isolation && used_marks == marks.len());
        report.check(
            "complete-framing",
            complete && consumed(&records) == dispatch.capture.len(),
        );
    } else {
        report.check(
            "complete-framing",
            complete && framer.position == dispatch.capture.len(),
        );
        report.check("isolated-errors", isolation);
    }
    report.check(
        "ack-integrity",
        authentic && imported.len() == sources.len(),
    );
    Ok(records)
}

pub(super) fn deframe(
    archive: &Archive,
    dispatch: &Dispatch,
    args: [&str; 5],
    report: &mut Report,
) -> Result<Vec<Frame>, EngineError> {
    let [framing, decoder, errors, integrity, grouping] = args;
    let options = Options::parse([framing, decoder, errors, integrity])?;
    let edges = match grouping {
        "network" => archive.chunk_edges.clone(),
        "whole" => Vec::new(),
        offsets => offsets
            .split(',')
            .map(|edge| offset(edge, 4))
            .collect::<Result<Vec<_>, _>>()?,
    };
    if !valid_edges(&edges, dispatch.capture.len()) {
        return Err(bad_input(
            "Chunk offsets must be increasing interior byte offsets.",
            4,
        ));
    }
    evaluate(dispatch, &options, &edges, None, report)
}

pub(super) fn valid_ingestion(dispatch: &Dispatch, recorded: &[Frame]) -> bool {
    let mut report = Report::new(Default::default(), super::Operation::Deframe);
    evaluate(dispatch, &Options::REFERENCE, &[], None, &mut report)
        .is_ok_and(|frames| report.solved && frames == recorded)
}

impl FrameRecovery {
    fn restore(data: &Dataset, dispatch: &Dispatch, saved: Option<&Self>) -> Self {
        let bytes = &dispatch.capture;
        let mut intervals = saved
            .filter(|state| {
                state.incident == data.incident
                    && state.capture_digest == dispatch.capture_digest
                    && state.intervals.len() <= MAX_MARKS
                    && state
                        .intervals
                        .windows(2)
                        .all(|pair| pair[0].prefix < pair[1].prefix)
            })
            .map(|state| state.intervals.clone())
            .unwrap_or_default();
        intervals.retain(|mark| {
            invalid_frame_at(bytes, mark.prefix)
                .is_some_and(|payload| mark.end == mark.prefix + 2 + payload.len())
        });
        Self {
            incident: data.incident.clone(),
            capture_digest: dispatch.capture_digest.clone(),
            intervals,
            cursor: 0,
        }
    }

    fn update_mark(
        &mut self,
        dispatch: &Dispatch,
        prefix: usize,
        end: &str,
        report: &mut Report,
    ) -> Result<bool, EngineError> {
        let end = (end != "clear")
            .then(|| decimal_offset(end, 1))
            .transpose()?;
        let payload = invalid_frame_at(&dispatch.capture, prefix);
        let index = self
            .intervals
            .binary_search_by_key(&prefix, |mark| mark.prefix);
        let valid = payload.is_some_and(|payload| {
            end.is_none_or(|end| end == prefix + 2 + payload.len())
                && (end.is_none() || index.is_ok() || self.intervals.len() < MAX_MARKS)
        });
        report.check("quarantine-span", valid);
        if !valid {
            report.row(
                "Mark rejected",
                ["Use the full interval of one reachable frame with invalid UTF-8."],
            );
            return Ok(false);
        }
        if let Some(end) = end {
            let mark = Interval { prefix, end };
            report.row(
                "Marked for quarantine",
                [format!("Original frame [{prefix},{end})")],
            );
            if let Err(insert) = index {
                self.intervals.insert(insert, mark);
                return Ok(true);
            }
        } else if let Ok(index) = index {
            self.intervals.remove(index);
            report.row("Quarantine cleared", [format!("Original prefix {prefix}")]);
            return Ok(true);
        } else {
            report.row("No quarantine mark", [format!("Original prefix {prefix}")]);
        }
        Ok(false)
    }

    fn replay(
        &mut self,
        archive: &Archive,
        dispatch: &Dispatch,
        report: &mut Report,
    ) -> Result<Vec<Frame>, EngineError> {
        let frames = evaluate(
            dispatch,
            &Options::REFERENCE,
            &archive.chunk_edges,
            Some(&self.intervals),
            report,
        )?;
        self.cursor = consumed(&frames);
        Ok(frames)
    }
}

fn ingestion_summary(cursor: usize, len: usize, frames: &[Frame], report: &mut Report) {
    let mut acks = 0;
    let mut retained = 0;
    let mut heartbeats = 0;
    for frame in frames {
        match frame.disposition {
            Disposition::Accepted { .. } => acks += 1,
            Disposition::Quarantined { .. } => retained += 1,
            Disposition::Heartbeat => heartbeats += 1,
        }
    }
    report.row(
        "Application ingestion",
        [format!("{cursor} of {len} original bytes · {acks} verified ACKs · {retained} retained rejected payloads · {heartbeats} heartbeat{}", if heartbeats == 1 { "" } else { "s" })],
    );
    if let Some(summary) = report.rows.pop() {
        report.rows.insert(0, summary);
    }
}

impl FrameExercise {
    pub(super) fn validate(&self, archive: &Archive) -> Result<(), EngineError> {
        if self.version != VERSION
            || !capture(archive, &archive.sources)
                .is_some_and(|bytes| digest(&bytes) == self.capture_digest)
        {
            return Err(invalid(
                "The receiver exercise does not match the canonical capture digest.",
            ));
        }
        Ok(())
    }

    pub(super) fn run(
        &self,
        data: &Dataset,
        archive: &Archive,
        dispatch: Option<&Dispatch>,
        command: Operation,
        args: &[&str],
        staged: Option<&Handoff>,
        committed: Option<&Handoff>,
        report: &mut Report,
    ) -> Result<(), EngineError> {
        report.transition = Some(Transition::Unchanged);
        let Some(dispatch) = dispatch else {
            return Ok(());
        };
        match (command, args) {
            (Operation::Capture, [start, count]) => {
                show_capture(archive, dispatch, start, count, report)?
            }
            (Operation::FrameCheck, [prefix]) => {
                frame_check(&dispatch.capture, decimal_offset(prefix, 0)?, report)
            }
            (Operation::Quarantine, [prefix, end]) => {
                let mut state =
                    FrameRecovery::restore(data, dispatch, report.context.frame_recovery.as_ref());
                if state.update_mark(dispatch, decimal_offset(prefix, 0)?, end, report)? {
                    let mut review = Report::new(Context::default(), Operation::Ingest);
                    state.replay(archive, dispatch, &mut review)?;
                    report.context = Context {
                        frame_recovery: Some(state),
                        ..Context::default()
                    };
                    report.transition = Some(Transition::ReplaceAndInvalidate);
                }
            }
            (Operation::Ingest | Operation::ReviewFrames, []) => {
                let mut state =
                    FrameRecovery::restore(data, dispatch, report.context.frame_recovery.as_ref());
                let recorded = committed
                    .or(staged)
                    .filter(|_| matches!(command, Operation::ReviewFrames));
                let recorded_frames = match data.prior_evidence(recorded) {
                    Some(Evidence::Ingestion { evidence })
                        if &evidence.dispatch == dispatch && evidence.frames.len() <= MAX_MARKS =>
                    {
                        Some(&evidence.frames)
                    }
                    _ => None,
                };
                if let Some(frames) = recorded_frames.filter(|_| committed.is_some()) {
                    state.intervals = frames
                        .iter()
                        .filter_map(|frame| {
                            matches!(frame.disposition, Disposition::Quarantined { .. }).then_some(
                                Interval {
                                    prefix: frame.offset,
                                    end: frame
                                        .offset
                                        .saturating_add(2)
                                        .saturating_add(frame.payload.len()),
                                },
                            )
                        })
                        .collect();
                }
                let frames = state.replay(archive, dispatch, report)?;
                ingestion_summary(state.cursor, dispatch.capture.len(), &frames, report);
                if recorded.is_some() {
                    report.check("recorded-proof", recorded_frames == Some(&frames));
                }
                if report.solved {
                    report.handoff = Some(data.handoff(Evidence::Ingestion {
                        evidence: Ingestion {
                            dispatch: dispatch.clone(),
                            frames,
                        },
                    }));
                }
                report.context = Context {
                    frame_recovery: Some(state),
                    ..Context::default()
                };
                report.transition =
                    Some(if matches!(command, Operation::Ingest) && !report.solved {
                        Transition::ReplaceAndInvalidate
                    } else {
                        Transition::ReplaceWorkspace
                    });
            }
            _ => {
                return Err(bad_input(
                    "Incorrect number of operation arguments.",
                    args.len(),
                ))
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::recovery::{archive::Release, Operation};

    fn dispatch_with(capture: Vec<u8>) -> Dispatch {
        Dispatch {
            capture_digest: digest(&capture),
            capture,
            release: Release {
                identities: vec![],
                outbox: vec![],
            },
            routes: vec![],
        }
    }

    #[test]
    fn framing_waits_for_prefix_and_payload_and_keeps_next_frame() {
        let mut framer = Framer::new(Framing::Be);
        for byte in [0, 3, 0xe2, 0x9c] {
            framer.pending.push(byte);
            assert_eq!(framer.next(), Ok(None));
        }
        framer
            .pending
            .extend([0x93, 0, 0, 0, 2, 0xc0, 0xaf, 0, 1, b'Q']);
        assert_eq!(framer.next(), Ok(Some((0, vec![0xe2, 0x9c, 0x93]))));
        assert_eq!(framer.next(), Ok(Some((5, vec![]))));
        assert_eq!(framer.next(), Ok(Some((7, vec![0xc0, 0xaf]))));
        assert_eq!(framer.next(), Ok(Some((11, vec![b'Q']))));
        assert_eq!(framer.next(), Ok(None));
    }

    #[test]
    fn framing_bounds_and_utf8_error_lengths() {
        let mut framer = Framer::new(Framing::Be);
        framer.pending.extend([1, 1]);
        assert_eq!(framer.next(), Err(257));
        for (bytes, length) in [
            (&[0xc0, 0xaf][..], Some(1)),
            (&[0xe2, 0x82, b'X'], Some(2)),
            (&[0xe2, 0x82], None),
            (&[0xed, 0xa0, 0x80], Some(1)),
            (&[0xf4, 0x90, 0x80, 0x80], Some(1)),
            (&[0x80], Some(1)),
        ] {
            let error = std::str::from_utf8(bytes).unwrap_err();
            assert_eq!(error.valid_up_to(), 0);
            assert_eq!(error.error_len(), length);
        }
    }

    #[test]
    fn eof_reports_partial_headers_and_payloads_without_resync() {
        for capture in [vec![0], vec![0, 3, b'A']] {
            let dispatch = Dispatch {
                capture_digest: digest(&capture),
                capture,
                release: Release {
                    identities: vec![],
                    outbox: vec![],
                },
                routes: vec![],
            };
            let mut report = Report::new(Default::default(), Operation::Deframe);
            let frames = evaluate(&dispatch, &Options::REFERENCE, &[], None, &mut report).unwrap();
            assert!(frames.is_empty());
            assert!(!report.solved);
            assert!(report
                .rows
                .iter()
                .any(|row| row.label == "Incomplete at EOF"));
            assert!(
                !report
                    .checks
                    .iter()
                    .find(|check| check.id == "complete-framing")
                    .unwrap()
                    .passed
            );
        }
    }

    #[test]
    fn marked_replay_preserves_the_trusted_prefix_at_invalid_input() {
        let mut complete = vec![0, 0, 1, 0];
        complete.extend([0xc0; MAX_FRAME]);
        let dispatch = dispatch_with(complete);
        let mark = Interval {
            prefix: 2,
            end: 260,
        };
        assert_eq!(invalid_frame_at(&dispatch.capture, 2).unwrap().len(), 256);
        assert!(invalid_frame_at(&dispatch.capture, 4).is_none());
        for (marks, end) in [(&[][..], 2), (&[mark][..], 260)] {
            for split in 1..dispatch.capture.len() {
                let mut report = Report::new(Context::default(), Operation::Ingest);
                let records = evaluate(
                    &dispatch,
                    &Options::REFERENCE,
                    &[split],
                    Some(marks),
                    &mut report,
                )
                .unwrap();
                assert_eq!(consumed(&records), end);
                assert_eq!(report.solved, end == 260);
            }
        }
        for tail in [vec![1], vec![0, 3, 0xc0], vec![1, 1], vec![0, 1, b'A']] {
            let dispatch = dispatch_with([vec![0, 0], tail].concat());
            assert!(invalid_frame_at(&dispatch.capture, 2).is_none());
            let mut report = Report::new(Context::default(), Operation::Ingest);
            let records =
                evaluate(&dispatch, &Options::REFERENCE, &[], Some(&[]), &mut report).unwrap();
            assert_eq!(consumed(&records), 2);
            assert!(matches!(records[0].disposition, Disposition::Heartbeat));
            assert!(!report.solved);
        }
    }

    #[test]
    fn inspect_distinguishes_incomplete_and_oversized_frames_from_invalid_utf8() {
        for (bytes, verdict) in [
            (&[0][..], "Incomplete length prefix"),
            (&[0, 2, 0xc0][..], "Incomplete payload"),
            (&[1, 1][..], "Oversized frame"),
            (&[0, 2, 0xe2, 0x82][..], "Invalid UTF-8"),
        ] {
            let mut report = Report::new(Context::default(), Operation::FrameCheck);
            frame_check(bytes, 0, &mut report);
            assert!(report.rows.iter().any(|row| row.label == verdict));
            assert_eq!(
                report.rows.iter().any(|row| row.label == "Payload SHA-256"),
                verdict == "Invalid UTF-8"
            );
        }
    }
}
