import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Image, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Reminders from './Reminders';
import Mala from './Mala';
import Documents from './Documents';
import Today from './Today';
import Chat from './Chat';
import { refreshWidget } from './widget';
import Lock from './Lock';
import { scheduleMissed } from './missed';

const KEY = 'discipline-tracker-v1'; // never change this, or saved progress is lost
const NAVY = '#0f1f4b', CREAM = '#fffaf0';
const GOALS = ['Wake up at 5:30 AM', 'Gym / Exercise', 'Mala Jap & Meditation', 'Study / Skill Development', 'Good Health & Happiness'];
const REMEMBER = ['No Procrastination', 'No Mobile Addiction', 'Positive Mindset', 'Be Grateful', 'Keep Going'];

function Tracker() {
  const { width: screen } = useWindowDimensions();
  const width = Math.min(screen, 900);
  const cols = width >= 700 ? 25 : 10; // set both to 25 for the exact poster grid
  const cell = Math.floor((width - 12) / cols);
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((s) => setData({ days: {}, checks: {}, ...(s ? JSON.parse(s) : {}) }))
      .catch(() => setFailed(true)); // do not overwrite data we could not read
  }, []);

  const [wake, setWake] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setWake((n) => n + 1));
    return () => sub.remove();
  }, []);
  const today = new Date().toDateString();
  const markedToday = !!data && Object.entries(data.markedOn || {}).some(([d, on]) => on === today && data.days[d]);
  useEffect(() => {
    if (data) scheduleMissed(markedToday);
  }, [!!data, markedToday, today, wake]);

  const update = (change) =>
    setData((old) => {
      const next = change(old);
      AsyncStorage.setItem(KEY, JSON.stringify(next)).then(refreshWidget).catch(() =>
        Alert.alert('Not saved', 'Please free some phone storage and try again.'));
      return next;
    });

  const setDay = (d, done) => update((o) => ({ ...o, days: { ...o.days, [d]: done }, markedOn: { ...o.markedOn, [d]: done ? new Date().toDateString() : null } }));
  const undo = (d) =>
    data.days[d] && Alert.alert(`Unmark day ${d}?`, '', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Unmark', onPress: () => setDay(d, false) },
    ]);

  if (failed) return <Text style={st.msg}>Could not load your progress. Close the app and open it again.</Text>;
  if (!data) return <ActivityIndicator style={{ flex: 1 }} color={NAVY} />;

  const count = Object.values(data.days).filter(Boolean).length;

  const box = (title, items) => (
    <View style={st.box}>
      <Text style={st.boxTitle}>{title}</Text>
      {items.map((label) => {
        const on = !!data.checks[label];
        return (
          <Pressable key={label} style={st.row} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
            onPress={() => update((o) => ({ ...o, checks: { ...o.checks, [label]: !on } }))}>
            <View style={[st.check, on && { backgroundColor: NAVY }]}>
              {on && <Text style={st.tick}>✓</Text>}
            </View>
            <Text style={st.label}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ width, alignSelf: 'center', paddingBottom: 16 }}>
      <Image source={require('./assets/header.png')} style={{ width, height: (width * 264) / 1211 }} />
      <Text style={st.count}>{count} / 365 days completed</Text>
      <View style={st.bar}><View style={[st.fill, { width: `${(count / 365) * 100}%` }]} /></View>

      <View style={[st.grid, { width: cell * cols }]}>
        {Array.from({ length: 365 }, (_, i) => i + 1).map((d) => (
          <Pressable key={d} onPress={() => !data.days[d] && setDay(d, true)} onLongPress={() => undo(d)}
            accessibilityLabel={`Day ${d}${data.days[d] ? ', completed' : ''}`}
            style={{ width: cell, height: cell, padding: 1.5 }}>
            <View style={[st.day, data.days[d] && st.done]}>
              <Text allowFontScaling={false} style={[st.num, { fontSize: cell * 0.34 }, data.days[d] && { color: '#ffd329' }]}>{d}</Text>
              {data.days[d] && <View style={st.cross} />}
            </View>
          </Pressable>
        ))}
      </View>

      <View style={st.boxes}>
        {box('🏆 My Goals', GOALS)}
        {box('⭐ Remember', REMEMBER)}
      </View>
      <Mala />
      <Reminders />
      <View style={st.footer}>
        <Image source={require('./assets/slogan.png')} style={{ width: width * 0.7, height: (width * 0.7 * 256) / 480 }} />
        <Image source={require('./assets/climber.png')} style={{ width: width * 0.25, height: (width * 0.25 * 331) / 143 }} />
      </View>
    </ScrollView>
  );
}

export default function App() {
  const [page, setPage] = useState('Today');
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: CREAM }}>
        <StatusBar style="dark" />
        <View style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <View style={{ flex: 1, display: page === 'Tracker' ? 'flex' : 'none' }}>
            <Tracker />
          </View>
          {page === 'Today' && <Today open={setPage} />}
          {page === 'Documents' && <Documents />}
          {page === 'Notes' && <Chat />}
          <View style={st.tabs}>
            {['Today', 'Tracker', 'Documents', 'Notes'].map((name) => (
              <Pressable key={name} style={[st.tab, page === name && { backgroundColor: NAVY }]} onPress={() => setPage(name)}
                accessibilityRole="tab" accessibilityState={{ selected: page === name }}>
                <Text style={[st.tabText, page === name && { color: '#ffd329' }]}>{name}</Text>
              </Pressable>
            ))}
          </View>
        </KeyboardAvoidingView>
        <Lock />
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  tabs: { flexDirection: 'row', borderTopWidth: 2, borderColor: NAVY },
  tab: { flex: 1, paddingVertical: 14, alignItems: 'center' },
  tabText: { color: NAVY, fontWeight: '800' },
  msg: { margin: 32, fontSize: 16, color: NAVY },
  count: { textAlign: 'center', fontWeight: '800', color: NAVY, fontSize: 16, marginTop: 8 },
  bar: { height: 8, borderRadius: 4, backgroundColor: '#e8dfc8', margin: 8, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: '#f59300' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'center' },
  day: { flex: 1, borderRadius: 99, borderWidth: 1.5, borderColor: NAVY, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: NAVY },
  num: { fontWeight: '800', color: NAVY },
  cross: { position: 'absolute', width: '100%', height: 2.5, backgroundColor: '#e5391b', transform: [{ rotate: '-45deg' }] },
  boxes: { flexDirection: 'row', gap: 8, padding: 8 },
  box: { flex: 1, borderWidth: 2, borderColor: '#f0a000', borderRadius: 14, padding: 8, backgroundColor: '#fffdf5' },
  boxTitle: { backgroundColor: NAVY, color: '#fff', fontWeight: '800', textAlign: 'center', padding: 6, borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 36, gap: 6 },
  check: { width: 18, height: 18, borderWidth: 2, borderColor: NAVY, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  tick: { color: '#fff', fontSize: 12, fontWeight: '900' },
  label: { flex: 1, color: NAVY, fontWeight: '600', fontSize: 12 },
  footer: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
});
