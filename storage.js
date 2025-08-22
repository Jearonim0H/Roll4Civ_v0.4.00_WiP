// storage.js — Roll4Civ saves
import AsyncStorage from '@react-native-async-storage/async-storage';

const LIST_KEY = 'r4c_saves_list'; // array of meta entries

export async function listSaves() {
  const raw = await AsyncStorage.getItem(LIST_KEY);
  const list = raw ? JSON.parse(raw) : [];
  // newest first
  return list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function getLatestSaveMeta() {
  const list = await listSaves();
  return list[0] || null;
}

export async function saveGame(snapshot, name = '', isAutosave = false) {
  const id = `save_${Date.now()}`;
  const meta = {
    id,
    name: name || (isAutosave ? 'Autosave' : `Save ${new Date().toLocaleString()}`),
    turn: snapshot.turn ?? 1,
    population: snapshot.population ?? 0,
    race: snapshot.race ?? '—',
    createdAt: Date.now(),
    autosave: !!isAutosave,
  };
  await AsyncStorage.setItem(id, JSON.stringify(snapshot));
  const list = await listSaves();
  // If autosave, replace previous autosave meta if present
  if (isAutosave) {
    const withoutAuto = list.filter(s => !s.autosave);
    const prevAuto = list.find(s => s.autosave);
    if (prevAuto) {
      await AsyncStorage.removeItem(prevAuto.id).catch(() => {});
    }
    const next = [meta, ...withoutAuto];
    await AsyncStorage.setItem(LIST_KEY, JSON.stringify(next.slice(0, 30)));
    return meta;
  }
  list.unshift(meta);
  await AsyncStorage.setItem(LIST_KEY, JSON.stringify(list.slice(0, 30)));
  return meta;
}

export async function loadGame(id) {
  const raw = await AsyncStorage.getItem(id);
  return raw ? JSON.parse(raw) : null;
}

export async function deleteSave(id) {
  await AsyncStorage.removeItem(id);
  const list = await listSaves();
  const next = list.filter(s => s.id !== id);
  await AsyncStorage.setItem(LIST_KEY, JSON.stringify(next));
}

export async function clearAllSaves() {
  const list = await listSaves();
  for (const s of list) {
    await AsyncStorage.removeItem(s.id).catch(() => {});
  }
  await AsyncStorage.removeItem(LIST_KEY);
}