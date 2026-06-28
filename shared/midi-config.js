// デバイス種別プリセット: 機器ごとに受け付けるMIDIステータスコードを定義
// status 144 (0x90) = NoteOn ch1、status 153 (0x99) = NoteOn ch10 (電子ドラム標準)
const MIDI_DEVICE_PRESETS = [
  { id: "eDrum",   label: "電子ドラム",  statuses: [153] },
  { id: "lpd8",    label: "LPD8",        statuses: [144, 153] },
  { id: "poly800", label: "POLY800",     statuses: [144] },
];

// 全プリセットを通じて受け付けるステータスコードの和集合
const MIDI_ALL_STATUSES = [144, 153];

// MIDIノート番号 → ドラムパーツ名
const MIDI_NOTE_MAP = {
  36: "kick",
  37: "snare",
  38: "hihat",
  43: "hihatOpen",
  39: "hihatFoot",
  40: "crash",
  42: "ride",
};

// ドラムパーツ名 → MIDIノート番号 (MIDI_NOTE_MAP から自動導出)
const DRUM_MIDI_MAP = Object.fromEntries(
  Object.entries(MIDI_NOTE_MAP).map(([note, name]) => [name, Number(note)])
);
