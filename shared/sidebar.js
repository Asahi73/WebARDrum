let drumNodes = {};
const drumBuffers = {};
const reverbBufferUrl = '../IR/st_georges_medium.wav';
const audioContext = new AudioContext({ latencyHint: 'interactive' }); // デフォでインタラクティブ念の為
const drums = {
  kick: "inst/Sunset/Kick.mp3",
  snare: "inst/Sunset/Snare.mp3",
  hihat: "inst/Sunset/Hihat.mp3",
  hihatOpen: "inst/Sunset/HihatOpen.mp3",
  hihatFoot: "inst/Sunset/HihatFoot.mp3",
  crash: "inst/Sunset/Crash.mp3",
  ride: "inst/Sunset/Ride.mp3"
};
let reverbBuffer = null;
let activeHihatSource = null;

async function loadAudio(url) {
  const res = await fetch(url);
  const arrayBuffer = await res.arrayBuffer();
  return await audioContext.decodeAudioData(arrayBuffer);
}

async function setupDrums() {
  reverbBuffer = await loadAudio(reverbBufferUrl);
  for (let name in drums) {
    drumBuffers[name] = await loadAudio(`../${drums[name]}`);

    const gain = audioContext.createGain();
    const pan = audioContext.createStereoPanner();
    const dryGain = audioContext.createGain();
    const wetGain = audioContext.createGain();
    const convolver = audioContext.createConvolver();
    convolver.buffer = reverbBuffer;

    dryGain.connect(pan);
    convolver.connect(wetGain);
    wetGain.connect(pan);
    pan.connect(gain);
    gain.connect(audioContext.destination);

    drumNodes[name] = { gain, pan, dryGain, wetGain, convolver };
  }
}

function playDrum(name, velocity = 100) {
  const buffer = drumBuffers[name];
  if(!buffer) return;

  const source = audioContext.createBufferSource();
  source.buffer = buffer;

  const hihatVariants = ["hihat", "hihatOpen", "hihatFoot"];
  const isHihat = hihatVariants.includes(name);

  // ハイハットなら前のハイハットの音を停止
  if(isHihat && activeHihatSource) {
    try {
      activeHihatSource.stop();
    } catch (e) {
      // すでに停止済みの場合は無視
    } finally {
      activeHihatSource = null;
    }
  }

  const nodes = isHihat ? drumNodes.hihat : drumNodes[name]; // ハイハット３種の加工は一括で管理
  
  const velocityGain = audioContext.createGain();
  velocityGain.gain.value = velocity / 300; // MIDIのベロシティを正規化

  source.connect(velocityGain);
  velocityGain.connect(nodes.dryGain);
  velocityGain.connect(nodes.convolver);
  source.start();

  // 鳴っているハイハットを記録
  if (isHihat) {
    activeHihatSource = source;
  }
}

function onMidiMessage(event) {
  const [status, note, velocity] = event.data;
  if (MIDI_ALL_STATUSES.includes(status) && velocity > 0) {
    const drum = MIDI_NOTE_MAP[note];
    if (drum) playDrum(drum, velocity);

    if (window.onMidiJudge) {
      window.onMidiJudge(note);
    }
  }
}

let _midiAccess = null;

function updateDeviceList() {
  if (!_midiAccess) return;
  const select = document.getElementById('midi-device-select');
  const dot    = document.getElementById('midi-status-dot');
  const text   = document.getElementById('midi-status-text');
  if (!select) return;

  const savedId = loadValue('midi-device-id', 'all');

  // 「全デバイス」以外の選択肢をリセット
  select.innerHTML = '<option value="all">全デバイス</option>';
  _midiAccess.inputs.forEach(input => {
    const opt = document.createElement('option');
    opt.value = input.id;
    opt.textContent = input.name;
    select.appendChild(opt);
  });

  // 保存済みデバイスを復元（存在しなければ "all" に戻す）
  const exists = [..._midiAccess.inputs.keys()].includes(savedId);
  select.value = exists ? savedId : 'all';

  const hasDevices = _midiAccess.inputs.size > 0;
  dot.className  = 'midi-dot ' + (hasDevices ? 'midi-dot--on' : 'midi-dot--off');
  text.textContent = hasDevices ? '接続中' : '未接続';

  applyDeviceSelection();
}

function applyDeviceSelection() {
  if (!_midiAccess) return;
  const select = document.getElementById('midi-device-select');
  const selectedId = select ? select.value : 'all';

  _midiAccess.inputs.forEach(input => {
    input.onmidimessage = (selectedId === 'all' || input.id === selectedId)
      ? onMidiMessage
      : null;
  });

  if (select) saveValue('midi-device-id', selectedId);
}

function setupMidi() {
  if (!navigator.requestMIDIAccess) return;
  navigator.requestMIDIAccess().then(midiAccess => {
    _midiAccess = midiAccess;
    updateDeviceList();

    midiAccess.onstatechange = () => updateDeviceList();

    const select = document.getElementById('midi-device-select');
    if (select) {
      select.addEventListener('change', applyDeviceSelection);
    }
  }).catch(() => {
    const text = document.getElementById('midi-status-text');
    if (text) text.textContent = 'アクセス拒否';
  });
}

function setupSliders() {
  // BGMボリューム制御
  const bgmVol = document.getElementById('bgm-volume');
  if (bgmVol) {
    bgmVol.addEventListener('input', e => {
      const volume = e.target.value / 100; // 0-100を0-1に変換
      
      if (window.bgmGainNode) {
        window.bgmGainNode.gain.value = volume;
      }
      
      saveValue('bgm-volume', e.target.value);
    });
    
    // 保存された値を読み込み
    bgmVol.value = loadValue('bgm-volume', bgmVol.value);
    bgmVol.dispatchEvent(new Event('input'));
  }

  // メトロノームボリューム制御
  const metronomeVol = document.getElementById('metronome-volume');
  if (metronomeVol) {
    metronomeVol.addEventListener('input', e => {
      const volume = e.target.value / 100; // 0-100を0-1に変換
      
      if (window.metronomeGainNode) {
        window.metronomeGainNode.gain.value = volume;
      }
      
      saveValue('metronome-volume', e.target.value);
    });
    
    // 保存された値を読み込み
    metronomeVol.value = loadValue('metronome-volume', metronomeVol.value);
    metronomeVol.dispatchEvent(new Event('input'));
  }

  Object.entries(drumNodes).forEach(([name, nodes]) => {
    if (name === "hihatOpen" || name === "hihatFoot") return; // オープンとフットのスライダーはないため除外

    const vol = document.getElementById(`${name}-volume`);
    const pan = document.getElementById(`${name}-pan`);
    const rev = document.getElementById(`${name}-reverb`);

    vol.addEventListener("input", e => {
      nodes.gain.gain.value = e.target.value / 100;
      saveValue(`${name}-volume`, e.target.value);
    });
    pan.addEventListener("input", e => {
      nodes.pan.pan.value = e.target.value / 100;
      saveValue(`${name}-pan`, e.target.value);
    });
    rev.addEventListener("input", e => {
      const wet = e.target.value / 100;
      nodes.wetGain.gain.value = wet;
      nodes.dryGain.gain.value = 1 - wet;
      saveValue(`${name}-reverb`, e.target.value);
    });

    // 過去の設定を読み込み
    vol.value = loadValue(`${name}-volume`, vol.value);
    pan.value = loadValue(`${name}-pan`, pan.value);
    rev.value = loadValue(`${name}-reverb`, rev.value);

    // 強制初期化
    vol.dispatchEvent(new Event("input"));
    pan.dispatchEvent(new Event("input"));
    rev.dispatchEvent(new Event("input"));
  });
}

function saveValue(key, val) {
  localStorage.setItem(key, val);
}

function loadValue(key, fallback) {
  return localStorage.getItem(key) || fallback;
}

async function initSidebar() {
  const html = await fetch('../shared/sidebar.html').then(res => res.text());
  document.body.insertAdjacentHTML('beforeend', html);

  await setupDrums();
  setupMidi();
  setupSliders();
}

window.addEventListener('DOMContentLoaded', initSidebar);