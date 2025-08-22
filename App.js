// App.js — Roll4Civ v0.3.00 (title screen + pause, save/load, population/win goal)

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Image,
  Pressable,
  Modal,
  Switch,
  TextInput,
  FlatList,
  KeyboardAvoidingView,
  Dimensions,
  Platform,
} from 'react-native';
import { SafeAreaView, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

const VERSION = 'v0.4.00';
const { width, height } = Dimensions.get('window');

// ===== Data =====
const BIOMES = ['plains', 'forest', 'hills', 'swamp', 'coast', 'ruins'];
const BIOME_EMOJI = {
  plains: '🟩',
  forest: '🌲',
  hills: '⛰️',
  swamp: '🧪',
  coast: '🌊',
  ruins: '🏛️',
  fog: '❓',
  city: '👑',
  stone: '🪨',
  wood: '🪵',
  food: '🍖',
  gold: '🪙',
};

const RACES = [
  { id: 'high', name: 'Highlanders', blurb: 'Tough folk of stone and wind.', bonus: (b) => b === 'hills' ? 1.2 : 1.0 },
  { id: 'forest', name: 'Foresters', blurb: 'Quiet stewards of the green.', bonus: (b) => b === 'forest' ? 1.2 : 1.0 },
  { id: 'coast', name: 'Coastborn', blurb: 'Salt and spray in their blood.', bonus: (b) => b === 'coast' ? 1.2 : 1.0 },
  { id: 'plains', name: 'Plainsfolk', blurb: 'Herd-tenders and grain-sowers.', bonus: (b) => b === 'plains' ? 1.2 : 1.0 },
];

const WIN_GOAL = 200; // population to win

// ===== Helpers =====
function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

function makeGrid(size = 5) {
  const tiles = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const center = Math.abs(x - 2) + Math.abs(y - 2) <= 1;
      const biome = center ? 'plains'
        : BIOMES[Math.floor(Math.random() * BIOMES.length)];
      tiles.push({ x, y, biome, discovered: center, features: [] });
    }
  }
  return tiles;
}

function tileAt(grid, x, y) {
  return grid.find(t => t.x === x && t.y === y);
}

function favoredByRace(race, tile) {
  const r = RACES.find(r => r.id === race);
  return r ? (r.bonus(tile.biome) > 1.01) : false;
}

// Simple varied offline narrator — avoids repeating the same sentence twice.
function offlineNarrate(prev, context) {
  const bank = [
    `Your people toil beneath a sullen sky.`,
    `A quiet day—tools ring, fires banked.`,
    `The camp hums with work and low songs.`,
    `Scouts share news over bread and broth.`,
    `The wind smells of rain; tasks go on.`,
    `You spend the day steadying hands and hearts.`,
    `Small triumphs stitch the hours together.`,
    `Old tales are told as labor is shared.`,
  ];
  let line = bank[Math.floor(Math.random() * bank.length)];
  if (line === prev) line = bank[(bank.indexOf(line) + 3) % bank.length];

  const { action, delta } = context;
  const gains = [];
  if (delta.food) gains.push(`+${delta.food} Food`);
  if (delta.wood) gains.push(`+${delta.wood} Wood`);
  if (delta.stone) gains.push(`+${delta.stone} Stone`);
  if (delta.gold) gains.push(`+${delta.gold} Gold`);
  if (delta.morale) gains.push(`Morale ${delta.morale > 0 ? '+' : ''}${delta.morale}`);
  if (delta.population) gains.push(`Population ${delta.population > 0 ? '+' : ''}${delta.population}`);

  const outcome = gains.length ? `Outcome: ${gains.join(', ')}` : `Outcome: no change`;
  return { line, outcome };
}

// ===== Components =====
function StatRow({ label, value }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginVertical: 4 }}>
      <Text style={S.label}>{label}</Text>
      <Text style={S.value}>{value}</Text>
    </View>
  );
}

function RacePicker({ race, setRace }) {
  return (
    <View style={{ marginTop: 8 }}>
      {RACES.map(r => (
        <Pressable
          key={r.id}
          onPress={() => setRace(r.id)}
          style={[
            S.raceRow,
            race === r.id && { borderColor: '#3b82f6' },
          ]}
        >
          <Text style={S.raceTitle}>{r.name}</Text>
          <Text style={S.raceSub}>{r.blurb}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Map({ grid, selected, onSelect, tileSize = 24, padding = 6, city }) {
  const size = Math.sqrt(grid.length) | 0;

  // Base visual box the tile draws inside (your old `tileSize + 10`)
  const innerBox = tileSize + 10;

  // Your S.tile has: margin: 4 (adds 8 horizontally) and borderWidth: 2 (adds 4)
  // So the total horizontal footprint per cell is:
  const cellFootprint = innerBox + 8 + 4; // == innerBox + 12

  return (
    <View style={[S.mapWrap, { padding }]}>
      <View
        style={{
          width: size * cellFootprint,    // <- key: make room for N cells per row
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'flex-start',
        }}
      >
        {grid.map((t) => {
          const picked = selected.x === t.x && selected.y === t.y;
          const isCity = city && city.x === t.x && city.y === t.y;
          const seen = t.discovered || isCity;
          let symbol = seen ? (BIOME_EMOJI[t.biome] ?? '·') : BIOME_EMOJI.fog;
          if (isCity) symbol = BIOME_EMOJI.city;
          const favored =
            seen && favoredByRace ? favoredByRace(selected.race || 'plains', t) : false;

          return (
            <Pressable
              key={`${t.x}-${t.y}`}
              onPress={() => onSelect({ x: t.x, y: t.y })}
              style={[
                S.tile,
                {
                  width: innerBox,
                  height: innerBox,
                  borderColor: picked ? '#3b82f6' : favored ? '#22c55e' : '#2b2f38',
                },
              ]}
            >
              <Text style={{ fontSize: tileSize * 0.75 }}>{symbol}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// ===== Storage helpers =====
const SAVE_KEY_LATEST = 'r4c.latest';
const SAVE_KEY_SLOTS = 'r4c.slots';

async function saveLatest(payload) {
  await AsyncStorage.setItem(SAVE_KEY_LATEST, JSON.stringify(payload));
}
async function loadLatest() {
  const s = await AsyncStorage.getItem(SAVE_KEY_LATEST);
  return s ? JSON.parse(s) : null;
}
async function listSlots() {
  const raw = await AsyncStorage.getItem(SAVE_KEY_SLOTS);
  return raw ? JSON.parse(raw) : [];
}
async function saveToSlot(name, payload) {
  const slots = await listSlots();
  const idx = slots.findIndex(s => s.name === name);
  const now = new Date().toISOString();
  const meta = { name, date: now };
  if (idx >= 0) slots[idx] = meta; else slots.push(meta);
  await AsyncStorage.setItem(SAVE_KEY_SLOTS, JSON.stringify(slots));
  await AsyncStorage.setItem(`r4c.slot.${name}`, JSON.stringify(payload));
}
async function loadFromSlot(name) {
  const raw = await AsyncStorage.getItem(`r4c.slot.${name}`);
  return raw ? JSON.parse(raw) : null;
}
async function deleteSlot(name) {
  const slots = await listSlots();
  const filtered = slots.filter(s => s.name !== name);
  await AsyncStorage.setItem(SAVE_KEY_SLOTS, JSON.stringify(filtered));
  await AsyncStorage.removeItem(`r4c.slot.${name}`);
}

// ===== Main App =====
function GameApp() {
  // Title / mode
  const [showTitle, setShowTitle] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);

  // Pregame (title)
  const [race, setRace] = useState('high');
  const [grid, setGrid] = useState(() => makeGrid(5));
  const [selected, setSelected] = useState({ x: 2, y: 2, race: 'high' });

  // Game state
  const [turn, setTurn] = useState(1);
  const [city, setCity] = useState({ x: 2, y: 2 });
  const [defense, setDefense] = useState(0);
  const [morale, setMorale] = useState(50);
  const [population, setPopulation] = useState(20);
  const [techs, setTechs] = useState([]);
  const [resources, setResources] = useState({ food: 40, wood: 20, stone: 10, gold: 5 });
  const [events, setEvents] = useState([]);
  const [action, setAction] = useState(null); // 'hunt' | 'mine' | 'granary' | 'palisade' | 'explore'
  const prevLine = useRef('');

  // Modals
  const [showLoad, setShowLoad] = useState(false);
  const [loadSlots, setLoadSlots] = useState([]);
  const [showSettings, setShowSettings] = useState(false);
  const [showPause, setShowPause] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);

  // Safe area
  const insets = useSafeAreaInsets();

  useEffect(() => {
    setSelected((s) => ({ ...s, race }));
  }, [race]);

  // ===== Title actions =====
  const refreshSaves = async () => {
    const slots = await listSlots();
    setLoadSlots(slots.sort((a, b) => (a.date < b.date ? 1 : -1)));
  };

  const onContinueLatest = async () => {
    const save = await loadLatest();
    if (!save) return;
    hydrateFromSave(save);
    setShowTitle(false);
  };

  const startGame = () => {
    const g = makeGrid(5);
    // reveal center + neighbors
    g.forEach(t => {
      if (Math.abs(t.x - selected.x) + Math.abs(t.y - selected.y) <= 1) t.discovered = true;
    });
    setGrid(g);
    setCity({ x: selected.x, y: selected.y });
    setResources({ food: 40, wood: 20, stone: 10, gold: 5 });
    setDefense(0);
    setMorale(50);
    setPopulation(20);
    setTechs([]);
    setEvents([]);
    setTurn(1);
    setAction(null);
    setShowTitle(false);
    setShowTutorial(true);
  };

  // ===== Save/Load in-game =====
  function snapshot() {
    return {
      version: VERSION,
      race, grid, selected, turn, city, defense, morale, population, techs, resources, events,
      offlineMode,
    };
  }
  function hydrateFromSave(s) {
    setRace(s.race);
    setGrid(s.grid);
    setSelected(s.selected);
    setTurn(s.turn);
    setCity(s.city);
    setDefense(s.defense);
    setMorale(s.morale);
    setPopulation(s.population);
    setTechs(s.techs);
    setResources(s.resources);
    setEvents(s.events || []);
    setOfflineMode(!!s.offlineMode);
  }

  const handleSaveQuick = async () => {
    await saveLatest(snapshot());
    setShowPause(false);
    toast(`Saved (quick)`);
  };
  const handleSaveNamed = async (name) => {
    if (!name) return;
    await saveToSlot(name, snapshot());
    await refreshSaves();
    toast(`Saved as "${name}"`);
  };
  const handleLoadLatest = async () => {
    const s = await loadLatest();
    if (s) {
      hydrateFromSave(s);
      setShowPause(false);
      toast('Loaded latest');
    }
  };
  const handleExitToTitle = async () => {
    await saveLatest(snapshot());
    setShowPause(false);
    setShowTitle(true);
  };

  // ===== Game mechanics =====
  function roll(n = 20) {
    return Math.floor(Math.random() * n) + 1;
  }

  function resolveAction() {
    const t = tileAt(grid, selected.x, selected.y);
    let delta = { food: 0, wood: 0, stone: 0, gold: 0, morale: 0, population: 0, defense: 0 };
    let kind = action || 'wait';

    // biome gates
    const biome = t.biome;
    const raceBonus = (RACES.find(r => r.id === race)?.bonus(biome) || 1);

    const d20 = roll();
    const mult = d20 >= 18 ? 1.5 : d20 <= 3 ? 0.5 : 1.0;
    const bias = raceBonus;

    if (kind === 'hunt') {
  if (['plains', 'forest', 'swamp'].includes(biome)) {
    // ✅ good biomes for hunting
    delta.food = Math.round((5 + Math.random() * 8) * mult * bias);
    if (d20 <= 3) delta.morale -= 1;
    if (d20 >= 18) delta.morale += 1;
  } else {
    // ⚠️ off-biome hunting: meager returns, higher risk
    // hills/ruins/coast -> you scrounge a little at a fatigue cost
    delta.food += 1;         // tiny scrap found
    delta.food -= 2;         // fatigue/consumption
    if (biome === 'ruins') delta.morale -= 1; // creepy/unsafe
    if (d20 <= 8) delta.morale -= 1;          // higher fail risk
  }
} else if (kind === 'mine') {
  if (['hills', 'ruins'].includes(biome)) {
    // ✅ good biomes for mining
    delta.stone = Math.round((3 + Math.random() * 6) * mult * bias);
    if (d20 <= 3) delta.morale -= 1;
  } else {
    // ⚠️ off-biome mining: token stone but real costs
    // Example you suggested: plains -> +1 stone, -5 food
    delta.stone += 1;        // you CAN pry some rock anywhere
    delta.food -= 5;         // heavy labor, supplies burned
    if (d20 <= 5) delta.morale -= 1;  // rough day
  }
}
    } else if (kind === 'granary') {
      if (resources.wood >= 20 && resources.stone >= 10) {
        delta.wood -= 20; delta.stone -= 10;
        delta.food += Math.ceil((resources.food) * 0.1);
        delta.morale += d20 >= 18 ? 2 : 0;
      }
    } else if (kind === 'palisade') {
      if (resources.wood >= 30) {
        delta.wood -= 30;
        delta.defense += 1;
        if (d20 >= 18) delta.morale += 1;
      }
    } else if (kind === 'explore') {
      // reveal neighbors
      const g2 = grid.map(tt => {
        if (Math.abs(tt.x - selected.x) + Math.abs(tt.y - selected.y) === 1) {
          return { ...tt, discovered: true };
        }
        return tt;
      });
      setGrid(g2);
      delta.morale += 0; // neutral
    } else {
      // wait/do nothing
    }

    // apply resource deltas
    setResources(prev => ({
      food: clamp(prev.food + (delta.food || 0), 0, 9999),
      wood: clamp(prev.wood + (delta.wood || 0), 0, 9999),
      stone: clamp(prev.stone + (delta.stone || 0), 0, 9999),
      gold: clamp(prev.gold + (delta.gold || 0), 0, 9999),
    }));
    if (delta.defense) setDefense(d => d + delta.defense);
    if (delta.morale) setMorale(m => clamp(m + delta.morale, 0, 100));

    // population growth (basic): surplus food -> growth ; morale nudges it
    const surplus = Math.max(0, resources.food + (delta.food || 0) - 20);
    const growth = Math.round((surplus / 40) * (1 + (morale + (delta.morale || 0) - 50) / 100));
    const popChange = clamp(growth, 0, 6);
    setPopulation(p => p + popChange);
    delta.population = popChange;

    // log event (offline or placeholder online)
    const { line, outcome } = offlineNarrate(prevLine.current, { action: kind, delta });
    prevLine.current = line;
    setEvents(ev => [{ id: Date.now().toString(), line, outcome }, ...ev].slice(0, 30));

    // advance turn and autosave
    setTurn(t => t + 1);
    saveLatest(snapshot());

    // win check
    if (population + popChange >= WIN_GOAL) {
      setTimeout(() => {
        setShowPause(true);
        toast(`Victory! Population reached ${WIN_GOAL}.`);
      }, 300);
    }
  }

  function toast(msg) {
    // quick inline toast imitation at the bottom via events
    setEvents(ev => [{ id: (Date.now() + 1).toString(), line: msg, outcome: '' }, ...ev].slice(0, 30));
  }

  // ===== UI =====
  const ActionButton = ({ label, onPress }) => (
    <Pressable style={S.actionChip} onPress={onPress}>
      <Text style={S.actionChipText}>{label}</Text>
    </Pressable>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#0b0d12', paddingTop: insets.top }}>
      {showTitle ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            alignItems: 'center',
            paddingTop: 14,
            paddingBottom: Math.max(24, insets.bottom + 24),
            paddingHorizontal: 16,
          }}
          showsVerticalScrollIndicator={false}
        >
          {/* ===== TITLE SCREEN (distinct) ===== */}
          <Image
            source={require('./assets/title.png')}
            resizeMode="contain"
            style={{
              width: Math.min(360, Math.max(220, width * 0.68)),
              height: Math.min(260, Math.max(140, height * 0.28)),
              marginBottom: 16,
            }}
          />
          {/* Buttons */}
          <View style={{ width: '100%', maxWidth: 460 }}>
            <View style={{ gap: 12 }}>
              <Pressable style={[S.bigBtn, { backgroundColor: '#22c55e' }]} onPress={onContinueLatest}>
                <Text style={S.bigBtnText}>Continue</Text>
              </Pressable>
              <Pressable style={[S.bigBtn, { backgroundColor: '#3a86ff' }]} onPress={startGame}>
                <Text style={S.bigBtnText}>New Game</Text>
              </Pressable>
              <Pressable
                style={[S.bigBtn, { backgroundColor: '#64748b' }]}
                onPress={async () => { await refreshSaves(); setShowLoad(true); }}
              >
                <Text style={S.bigBtnText}>Load Game</Text>
              </Pressable>
              <Pressable style={[S.bigBtn, { backgroundColor: '#334155' }]} onPress={() => setShowSettings(true)}>
                <Text style={S.bigBtnText}>Settings</Text>
              </Pressable>
            </View>
          </View>

          {/* Quick pregame */}
          <View style={{ width: '100%', maxWidth: 520, marginTop: 20 }}>
            <Text style={S.hdrTitle}>Founding Site & Race (optional)</Text>

            <View style={[S.headerRow, { flexWrap: 'wrap', rowGap: 12 }]}>
              <View style={[S.sideBox, { width: Math.min(160, Math.max(130, width * 0.35)) }]}>
                <Text style={S.hdrTitle}>Race</Text>
                <RacePicker race={race} setRace={setRace} />
              </View>

              <View style={[S.mapBox, { minWidth: 210, alignItems: 'center' }]}>
                <Map
                  grid={grid}
                  selected={{ ...selected, race }}
                  onSelect={(p) => setSelected({ ...p, race })}
                  tileSize={width < 400 ? 20 : 24}
                  padding={6}
                  city={{ x: selected.x, y: selected.y }}
                />
                <Text style={S.cityText}>Tap a tile to found your city</Text>
              </View>

              <View style={[S.sideBoxRight, { width: Math.min(170, Math.max(140, width * 0.38)) }]}>
                <Text style={S.hdrTitle}>Mode</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <Text style={S.hdrTextSmall}>Use Offline Mode</Text>
                  <Switch value={offlineMode} onValueChange={setOfflineMode} />
                </View>
              </View>
            </View>
          </View>

          <Text style={[S.versionTag, { alignSelf: 'flex-end', marginTop: 10 }]}>{VERSION}</Text>

          {/* Title Modals */}
          <Modal visible={showLoad} transparent animationType="fade" onRequestClose={() => setShowLoad(false)}>
            <View style={S.modalWrap}>
              <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <View style={S.modalCardWide}>
                  <Text style={S.modalTitle}>Load Game</Text>
                  <FlatList
                    data={loadSlots}
                    keyExtractor={(item) => item.name}
                    renderItem={({ item }) => (
                      <View style={S.slotRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={S.slotTitle}>{item.name}</Text>
                          <Text style={S.slotSub}>{new Date(item.date).toLocaleString()}</Text>
                        </View>
                        <Pressable
                          style={[S.smallBtn, { backgroundColor: '#3a86ff' }]}
                          onPress={async () => {
                            const s = await loadFromSlot(item.name);
                            if (s) { hydrateFromSave(s); setShowLoad(false); setShowTitle(false); }
                          }}
                        >
                          <Text style={S.smallBtnText}>Load</Text>
                        </Pressable>
                        <Pressable
                          style={[S.smallBtn, { backgroundColor: '#ef4444' }]}
                          onPress={async () => { await deleteSlot(item.name); await refreshSaves(); }}
                        >
                          <Text style={S.smallBtnText}>Delete</Text>
                        </Pressable>
                      </View>
                    )}
                    ListEmptyComponent={<Text style={S.modalText}>No saved games.</Text>}
                    style={{ maxHeight: height * 0.5, marginVertical: 8 }}
                  />
                  <View style={S.modalBtnRow}>
                    <Pressable style={S.modalBtn} onPress={() => setShowLoad(false)}>
                      <Text style={S.modalBtnText}>Close</Text>
                    </Pressable>
                  </View>
                </View>
              </KeyboardAvoidingView>
            </View>
          </Modal>

          <Modal visible={showSettings} transparent animationType="fade" onRequestClose={() => setShowSettings(false)}>
            <View style={S.modalWrap}>
              <View style={S.modalCard}>
                <Text style={S.modalTitle}>Settings</Text>
                <Text style={S.modalText}>• Version {VERSION}{'\n'}• Offline mode toggle is on title screen.</Text>
                <View style={S.modalBtnRow}>
                  <Pressable style={S.modalBtn} onPress={() => setShowSettings(false)}>
                    <Text style={S.modalBtnText}>Close</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </Modal>
        </ScrollView>
      ) : (
        <>
          {/* ===== GAME SCREEN ===== */}
          <View style={{ flex: 1 }}>
            {/* Tutorial */}
            <Modal visible={showTutorial} transparent animationType="fade" onRequestClose={() => setShowTutorial(false)}>
              <View style={S.modalWrap}>
                <KeyboardAvoidingView behavior="padding">
                  <View style={S.modalCard}>
                    <Text style={S.modalTitle}>How to Play</Text>
                    <Text style={S.modalText}>
                      • Select a discovered tile action{'\n'}
                      • Use the action chips to gather/build{'\n'}
                      • Resolve Turn updates resources & growth{'\n'}
                      • Reach {WIN_GOAL} Population to win
                    </Text>
                    <View style={S.modalBtnRow}>
                      <Pressable style={S.modalBtn} onPress={() => setShowTutorial(false)}>
                        <Text style={S.modalBtnText}>Close</Text>
                      </Pressable>
                    </View>
                  </View>
                </KeyboardAvoidingView>
              </View>
            </Modal>

            {/* Pause menu */}
            <Modal visible={showPause} transparent animationType="fade" onRequestClose={() => setShowPause(false)}>
              <View style={S.modalWrap}>
                <View style={S.modalCard}>
                  <Text style={S.modalTitle}>Paused</Text>
                  <View style={{ gap: 10, marginTop: 8 }}>
                    <Pressable style={[S.bigBtn, { backgroundColor: '#22c55e' }]} onPress={() => setShowPause(false)}>
                      <Text style={S.bigBtnText}>Resume</Text>
                    </Pressable>
                    <Pressable style={[S.bigBtn, { backgroundColor: '#3a86ff' }]} onPress={handleSaveQuick}>
                      <Text style={S.bigBtnText}>Save</Text>
                    </Pressable>
                    <Pressable
                      style={[S.bigBtn, { backgroundColor: '#64748b' }]}
                      onPress={async () => { await refreshSaves(); setShowLoad(true); setShowPause(false); }}
                    >
                      <Text style={S.bigBtnText}>Load</Text>
                    </Pressable>
                    <Pressable style={[S.bigBtn, { backgroundColor: '#334155' }]} onPress={handleExitToTitle}>
                      <Text style={S.bigBtnText}>Exit to Title</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            </Modal>

            {/* Header */}
            <View style={S.topBar}>
              <Text style={S.screenTitle}>Roll4Civ — Turn {turn}</Text>
              <Pressable
                style={[S.pauseBtn, { position: 'absolute', top: insets.top + 6, right: 12 }]}
                onPress={() => setShowPause(true)}
              >
                <Text style={S.pauseText}>⏸</Text>
              </Pressable>
            </View>

            {/* Scrollable game body */}
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ paddingBottom: Math.max(28, insets.bottom + 12) }}
              showsVerticalScrollIndicator={false}
            >
              {/* Map (slightly smaller) */}
              <View style={{ alignItems: 'center', marginTop: 8 }}>
                <Map
                  grid={grid}
                  selected={{ ...selected, race }}
                  onSelect={(p) => setSelected({ ...p, race })}
                  tileSize={Math.min(24, Math.max(18, Math.floor(width / 20)))}
                  padding={8}
                  city={city}
                />
                <Text style={S.cityNote}>
                  Race {RACES.find(r => r.id === race)?.name} • City ({city.x},{city.y})
                </Text>
              </View>

              {/* Stats row — wraps gracefully */}
              <View style={[S.statsRow, { flexWrap: 'wrap' }]}>
                <View style={[S.statsCol, { minWidth: 220, flexGrow: 1 }]}>
                  <Text style={S.hdrTitle}>Resources</Text>
                  <View style={S.statCard}>
                    <StatRow label={`${BIOME_EMOJI.food} Food`} value={resources.food} />
                    <StatRow label={`${BIOME_EMOJI.wood} Wood`} value={resources.wood} />
                    <StatRow label={`${BIOME_EMOJI.stone} Stone`} value={resources.stone} />
                    <StatRow label={`${BIOME_EMOJI.gold} Gold`} value={resources.gold} />
                  </View>
                </View>

                <View style={[S.statsCol, { minWidth: 220, flexGrow: 1 }]}>
                  <Text style={S.hdrTitle}>Status</Text>
                  <View style={S.statCard}>
                    <StatRow label={`🛡️ Defense`} value={defense} />
                    <StatRow label={`😊 Morale`} value={morale} />
                    <StatRow label={`👥 Population`} value={population} />
                  </View>
                </View>

                <View style={[S.statsCol, { minWidth: 180, flexGrow: 1 }]}>
                  <Text style={S.hdrTitle}>Techs</Text>
                  <View style={S.statCardMin}>
                    <Text style={S.placeholder}>{techs.length ? techs.join(', ') : '—'}</Text>
                  </View>
                </View>
              </View>

              {/* Tile info */}
              <View style={S.infoCard}>
                <Text style={S.infoTitle}>Tile Info</Text>
                <Text style={S.infoLine}>
                  ({selected.x},{selected.y}) • {tileAt(grid, selected.x, selected.y)?.biome.toUpperCase()}
                </Text>
                <Text style={S.infoSub}>
                  {(() => {
                    const b = tileAt(grid, selected.x, selected.y)?.biome;
                    if (b === 'hills') return 'Rich stone veins; defensible ground.';
                    if (b === 'forest') return 'Timber stands and wary game.';
                    if (b === 'plains') return 'Open fields; easy travel.';
                    if (b === 'coast') return 'Tide and trade beckon.';
                    if (b === 'ruins') return 'Old stones and secrets.';
                    if (b === 'swamp') return 'Risky terrain; rare herbs.';
                    return '—';
                  })()}
                </Text>
              </View>

              {/* Action bar */}
<ScrollView
  horizontal
  showsHorizontalScrollIndicator={false}
  contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 6, gap: 12 }}
>
  <Pressable
    style={[S.actionChip, action === 'hunt' && S.actionChipActive]}
    onPress={() => setAction('hunt')}
  >
    <Text style={S.actionChipText}>Hunt</Text>
  </Pressable>

  <Pressable
    style={[S.actionChip, action === 'mine' && S.actionChipActive]}
    onPress={() => setAction('mine')}
  >
    <Text style={S.actionChipText}>Mine</Text>
  </Pressable>

  <Pressable
    style={[S.actionChip, action === 'granary' && S.actionChipActive]}
    onPress={() => setAction('granary')}
  >
    <Text style={S.actionChipText}>Granary</Text>
  </Pressable>

  <Pressable
    style={[S.actionChip, action === 'palisade' && S.actionChipActive]}
    onPress={() => setAction('palisade')}
  >
    <Text style={S.actionChipText}>Palisade</Text>
  </Pressable>

  <Pressable
    style={[S.actionChip, action === 'explore' && S.actionChipActive]}
    onPress={() => setAction('explore')}
  >
    <Text style={S.actionChipText}>Explore</Text>
  </Pressable>

  <Pressable style={S.resolveBtn} onPress={resolveAction}>
    <Text style={S.resolveText}>Resolve Turn</Text>
  </Pressable>
</ScrollView>

              {/* Events */}
              <View style={{ paddingHorizontal: 16, marginTop: 6, paddingBottom: 56 }}>
                <Text style={S.hdrTitle}>Recent Events</Text>

                {events.length === 0 ? (
                  <Text style={[S.placeholder, { marginTop: 8 }]}>
                    No turns yet. Choose an action above.
                  </Text>
                ) : (
                  events.map((item, idx) => (
                    <View key={`${item.id}-${idx}`} style={S.eventCard}>
                      <Text style={S.eventLine}>{item.line}</Text>
                      {item.outcome ? <Text style={S.eventOutcome}>{item.outcome}</Text> : null}
                    </View>
                  ))
                )}
              </View>
            </ScrollView>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

// ===== Styles =====
const S = {
  // Title/buttons
  bigBtn: {
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
  },
  bigBtnText: { color: '#fff', fontSize: 18, fontWeight: '700' },

  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', columnGap: 12 },
  sideBox: { backgroundColor: '#111418', borderRadius: 14, padding: 10, borderWidth: 1, borderColor: '#22262d' },
  sideBoxRight: { backgroundColor: '#111418', borderRadius: 14, padding: 10, borderWidth: 1, borderColor: '#22262d' },
  mapBox: { backgroundColor: '#111418', borderRadius: 14, padding: 10, borderWidth: 1, borderColor: '#22262d' },

  hdrTitle: { color: '#e5e7eb', fontSize: 18, fontWeight: '800', marginBottom: 6 },
  hdrTextSmall: { color: '#cbd5e1', fontSize: 14 },
  versionTag: { color: '#94a3b8', fontSize: 12, opacity: 0.7 },

  // Map
  mapWrap: {
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#1f2430',
    backgroundColor: '#0f1319',
  },
  tile: {
    borderWidth: 2,
    borderRadius: 10,
    margin: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#151a22',
  },
  cityNote: {
  color: '#fff',
  marginTop: 6,
  textAlign: 'center',
},

  // Race picker
  raceRow: {
    borderWidth: 2, borderColor: '#2b2f38', borderRadius: 14,
    padding: 10, marginBottom: 10, backgroundColor: '#0f1319'
  },
  raceTitle: { color: '#e5e7eb', fontWeight: '800', fontSize: 16 },
  raceSub: { color: '#94a3b8', marginTop: 4 },

  // Top bar
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 6 },
  screenTitle: { color: '#e5e7eb', fontSize: 20, fontWeight: '900' },
  pauseBtn: { padding: 10, borderRadius: 10, backgroundColor: '#1f2937' },
  pauseText: { color: '#e5e7eb', fontSize: 16 },

  // Stats
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, gap: 10, marginTop: 10 },
  statsCol: { flex: 1 },
  statCard: { backgroundColor: '#0f1319', borderRadius: 14, borderWidth: 1, borderColor: '#22262d', padding: 10, marginTop: 6 },
  statCardMin: { backgroundColor: '#0f1319', borderRadius: 14, borderWidth: 1, borderColor: '#22262d', padding: 10, marginTop: 6, minHeight: 46 },
  label: { color: '#cbd5e1', fontSize: 14 },
  value: { color: '#e5e7eb', fontWeight: '800' },

  // Info
  infoCard: { backgroundColor: '#0f1319', borderRadius: 16, borderWidth: 1, borderColor: '#22262d', marginHorizontal: 16, marginTop: 12, padding: 12 },
  infoTitle: { color: '#e5e7eb', fontWeight: '900', fontSize: 16 },
  infoLine: { color: '#cbd5e1', marginTop: 6, fontSize: 14 },
  infoSub: { color: '#9aa4b2', fontStyle: 'italic', marginTop: 4 },

  // Actions
  actionChip: { backgroundColor: '#1f2937', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 24 },
  actionChipText: { color: '#e5e7eb', fontWeight: '800' },
  resolveBtn: { backgroundColor: '#3a86ff', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 16, marginLeft: 6 },
  resolveText: { color: '#fff', fontWeight: '900' },

  // Events
  eventCard: { backgroundColor: '#0f1319', borderRadius: 14, borderWidth: 1, borderColor: '#22262d', padding: 12, marginBottom: 10 },
  eventLine: { color: '#e5e7eb' },
  eventOutcome: { color: '#86efac', marginTop: 4, fontWeight: '800' },

  // Modals
  modalWrap: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center', justifyContent: 'center', padding: 16
  },
  modalCard: { backgroundColor: '#0f1319', borderRadius: 16, borderWidth: 1, borderColor: '#22262d', padding: 16, width: '92%', maxWidth: 520 },
  modalCardWide: { backgroundColor: '#0f1319', borderRadius: 16, borderWidth: 1, borderColor: '#22262d', padding: 16, width: '92%', maxWidth: 640 },
  modalTitle: { color: '#e5e7eb', fontWeight: '900', fontSize: 18 },
  modalText: { color: '#cbd5e1', marginTop: 8 },
  modalBtnRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 14 },
  modalBtn: { backgroundColor: '#1f2937', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12 },
  modalBtnText: { color: '#e5e7eb', fontWeight: '700' },

  // Save slots
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomColor: '#1f2430', borderBottomWidth: 1 },
  slotTitle: { color: '#e5e7eb', fontWeight: '800' },
  slotSub: { color: '#94a3b8', fontSize: 12 },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  smallBtnText: { color: '#fff', fontWeight: '800' },

  placeholder: { color: '#9aa4b2' },
};

export default function App() {
  return (
    <SafeAreaProvider>
      <GameApp />
    </SafeAreaProvider>
  );
}