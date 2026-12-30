import { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Notifications from 'expo-notifications';

const KEY = 'discipline-reminders-v1';
const NAVY = '#0f1f4b';
const DEFAULT = [{ id: 'invest', text: "Have you invested today's amount?", hour: 8, minute: 0 }];

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const clock = (h, m) => `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;

async function schedule(list) {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('daily', { name: 'Daily reminders', importance: Notifications.AndroidImportance.HIGH });
  }
  let perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) perm = await Notifications.requestPermissionsAsync();
  for (const n of await Notifications.getAllScheduledNotificationsAsync()) {
    if (!n.identifier.startsWith('missed-')) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }
  if (!perm.granted) return false;
  for (const r of list) {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Discipline Tracker', body: r.text, sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: r.hour, minute: r.minute, channelId: 'daily' },
    });
  }
  return true;
}

export default function Reminders() {
  const [list, setList] = useState(null);
  const [text, setText] = useState('');
  const [time, setTime] = useState(() => new Date(2027, 0, 1, 20, 0));
  const [picking, setPicking] = useState(false);
  const [problem, setProblem] = useState('');
  const queue = useRef(Promise.resolve());

  const sync = (next) => {
    queue.current = queue.current
      .then(() => schedule(next))
      .then((ok) => setProblem(ok ? '' : 'Notifications are off. Allow them in phone settings, then reopen the app.'))
      .catch(() => setProblem('Could not schedule reminders. Reopen the app to try again.'));
  };

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((s) => {
        const saved = s ? JSON.parse(s) : DEFAULT;
        setList(saved);
        sync(saved);
      })
      .catch(() => setProblem('Could not load reminders. Reopen the app.'));
  }, []);

  const save = (next) => {
    setList(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => Alert.alert('Not saved', 'Please free some phone storage.'));
    sync(next);
  };

  const add = () => {
    if (!text.trim()) return Alert.alert('Write a message for the reminder');
    save([...list, { id: String(Date.now()), text: text.trim(), hour: time.getHours(), minute: time.getMinutes() }]);
    setText('');
  };

  return (
    <View style={st.box}>
      <Text style={st.title}>🔔 Daily Reminders</Text>
      {!!problem && <Text style={st.problem}>{problem}</Text>}
      {list && (
        <>
          {list.map((r) => (
            <View key={r.id} style={st.row}>
              <Text style={st.text}>{clock(r.hour, r.minute)}  {r.text}</Text>
              <Pressable hitSlop={10} onPress={() => save(list.filter((x) => x.id !== r.id))}>
                <Text style={st.remove}>Remove</Text>
              </Pressable>
            </View>
          ))}
          <TextInput style={st.input} value={text} onChangeText={setText} placeholder="Reminder message" placeholderTextColor="#777" maxLength={100} />
          <View style={st.row}>
            {Platform.OS === 'android' && (
              <Pressable style={st.input} onPress={() => setPicking(true)}>
                <Text style={st.text}>{clock(time.getHours(), time.getMinutes())}</Text>
              </Pressable>
            )}
            {(picking || Platform.OS === 'ios') && (
              <DateTimePicker mode="time" value={time}
                onChange={(event, value) => {
                  setPicking(false);
                  if (event.type === 'set' && value) setTime(value);
                }} />
            )}
            <Pressable style={st.button} onPress={add}>
              <Text style={st.buttonText}>Add reminder</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  box: { margin: 8, padding: 8, gap: 8, borderWidth: 2, borderColor: '#f0a000', borderRadius: 14, backgroundColor: '#fffdf5' },
  title: { backgroundColor: NAVY, color: '#fff', fontWeight: '800', textAlign: 'center', padding: 6, borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  text: { flexShrink: 1, color: NAVY, fontWeight: '600' },
  remove: { color: '#c83218', fontWeight: '700' },
  problem: { color: '#c83218' },
  input: { borderWidth: 1.5, borderColor: NAVY, borderRadius: 8, padding: 10, color: NAVY },
  button: { backgroundColor: NAVY, borderRadius: 8, padding: 12 },
  buttonText: { color: '#ffd329', fontWeight: '800' },
});
