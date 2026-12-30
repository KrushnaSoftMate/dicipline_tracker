import { useEffect, useState } from 'react';
import { Alert, AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'discipline-home-v1';
const NAVY = '#0f1f4b';

export default function Home({ open }) {
  const [data, setData] = useState(null);
  const [task, setTask] = useState('');
  const [, setWake] = useState(0);
  const today = new Date().toDateString();

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((s) => setData(s ? JSON.parse(s) : { note: '', tasks: [], date: today }))
      .catch(() => Alert.alert('Could not load your notes and tasks', 'Close the app and open it again.'));
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setWake((n) => n + 1));
    return () => sub.remove();
  }, []);

  if (!data) return null;

  // On a new day, finished tasks are cleared and unfinished ones carry over.
  const tasks = data.date === today ? data.tasks : data.tasks.filter((t) => !t.done);

  const save = (change) => {
    const next = { ...data, tasks, date: today, ...change };
    setData(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => Alert.alert('Not saved', 'Please free some phone storage.'));
  };

  const add = () => {
    if (!task.trim()) return;
    save({ tasks: [...tasks, { id: String(Date.now()), text: task.trim(), done: false }] });
    setTask('');
  };

  return (
    <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text style={st.heading}>Quick Access</Text>
      <View style={st.row}>
        {[['📅', 'Tracker'], ['📁', 'Documents']].map(([icon, name]) => (
          <Pressable key={name} style={st.tile} onPress={() => open(name)}>
            <Text style={st.icon}>{icon}</Text>
            <Text style={st.tileText}>{name}</Text>
          </Pressable>
        ))}
      </View>

      <View style={st.box}>
        <Text style={st.title}>✅ Today's Tasks</Text>
        {tasks.map((t) => (
          <View key={t.id} style={st.row}>
            <Pressable style={{ flex: 1, paddingVertical: 6 }} accessibilityRole="checkbox" accessibilityState={{ checked: t.done }}
              onPress={() => save({ tasks: tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)) })}>
              <Text style={[st.text, t.done && st.done]}>{t.done ? '☑' : '☐'}  {t.text}</Text>
            </Pressable>
            <Pressable hitSlop={10} onPress={() => save({ tasks: tasks.filter((x) => x.id !== t.id) })}>
              <Text style={st.remove}>Remove</Text>
            </Pressable>
          </View>
        ))}
        <View style={st.row}>
          <TextInput style={[st.input, { flex: 1 }]} value={task} onChangeText={setTask} onSubmitEditing={add} placeholder="New task" placeholderTextColor="#777" />
          <Pressable style={st.button} onPress={add}><Text style={st.buttonText}>Add</Text></Pressable>
        </View>
      </View>

      <View style={st.box}>
        <Text style={st.title}>📝 Quick Note</Text>
        <TextInput style={[st.input, st.note]} multiline value={data.note} onChangeText={(note) => save({ note })}
          placeholder="Write anything here. It saves as you type." placeholderTextColor="#777" />
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  page: { padding: 12, gap: 12 },
  heading: { color: NAVY, fontSize: 22, fontWeight: '900' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: { flex: 1, backgroundColor: NAVY, borderRadius: 14, padding: 16, alignItems: 'center', gap: 6 },
  icon: { fontSize: 28 },
  tileText: { color: '#ffd329', fontWeight: '800' },
  box: { padding: 10, gap: 8, borderWidth: 2, borderColor: '#f0a000', borderRadius: 14, backgroundColor: '#fffdf5' },
  title: { color: NAVY, fontWeight: '900', fontSize: 16 },
  text: { color: NAVY, fontWeight: '600' },
  done: { textDecorationLine: 'line-through', opacity: 0.6 },
  remove: { color: '#c83218', fontWeight: '700' },
  input: { borderWidth: 1.5, borderColor: NAVY, borderRadius: 8, padding: 10, color: NAVY },
  note: { minHeight: 140, textAlignVertical: 'top' },
  button: { backgroundColor: NAVY, borderRadius: 8, padding: 12 },
  buttonText: { color: '#ffd329', fontWeight: '800' },
});
