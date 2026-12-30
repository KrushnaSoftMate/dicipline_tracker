import { useEffect, useState } from 'react';
import { Alert, AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import { refreshWidget, summary } from './widget';
import { CHAT_KEY } from './Chat';

const KEY = 'discipline-home-v1';
const NAVY = '#0f1f4b';
const read = (k, fallback) => AsyncStorage.getItem(k).then((s) => (s ? JSON.parse(s) : fallback));
const daysTo = (ms) => Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
const when = (n) => (n < 0 ? `${-n} days overdue` : n === 0 ? 'Due today' : `Due in ${n} days`);
// Same day next month, or the last day of a shorter month.
const nextMonth = (ms, dom) => {
  const d = new Date(ms);
  const last = new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() + 1, Math.min(dom, last), 12).getTime();
};

export default function Today({ open }) {
  const [data, setData] = useState(null);
  const [info, setInfo] = useState(null);
  const [form, setForm] = useState(null); // null, 'menu', 'Task', 'Payment' or 'Goal'
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState(new Date());
  const [picking, setPicking] = useState(false);
  const [monthly, setMonthly] = useState(true);

  const load = async () => {
    const h = await read(KEY, {});
    const today = new Date().toDateString();
    setData({
      tasks: h.date === today ? h.tasks : (h.tasks || []).filter((t) => !t.done),
      // the earlier single Quick Note becomes the first note
      notes: h.notes || (h.note ? [{ id: '1', text: h.note, pinned: true }] : []),
      payments: h.payments || [], goals: h.goals || [], date: today,
    });
    const [s, docs, reminders] = await Promise.all([summary(), read('discipline-documents-v1', []),
      read('discipline-reminders-v1', [{ hour: 8, minute: 0, text: "Have you invested today's amount?" }])]);
    const chat = await read(CHAT_KEY, h.notes || (h.note ? [{ pinned: true }] : []));
    setInfo({ ...s, docs, reminders, pinned: chat.filter((n) => n.pinned).length });
  };

  useEffect(() => {
    const safe = () => load().catch(() => Alert.alert('Could not load today', 'Close the app and open it again.'));
    safe();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && safe());
    return () => sub.remove();
  }, []);

  if (!data || !info) return null;

  const save = (change) => {
    const next = { ...data, ...change };
    setData(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).then(refreshWidget)
      .catch(() => Alert.alert('Not saved', 'Please free some phone storage.'));
  };
  const edit = (list, id, patch) => save({ [list]: data[list].map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  const drop = (list, id) => save({ [list]: data[list].filter((x) => x.id !== id) });

  const link = (label, onPress) => <Pressable hitSlop={10} onPress={onPress}><Text style={st.link}>{label}</Text></Pressable>;
  const card = (title, children) => <View style={st.card}><Text style={st.title}>{title}</Text>{children}</View>;
  const button = (label, onPress) => <Pressable key={label} style={st.button} onPress={onPress}><Text style={st.buttonText}>{label}</Text></Pressable>;

  const add = () => {
    if (!name.trim()) return Alert.alert('Enter a name');
    const item = { id: String(Date.now()), name: name.trim() };
    if (form === 'Task') save({ tasks: [...data.tasks, { id: item.id, text: item.name, done: false }] });
    if (form === 'Goal') save({ goals: [...data.goals, { ...item, percent: 0 }] });
    if (form === 'Payment') {
      if (!(Number(amount) > 0)) return Alert.alert('Enter the amount in numbers');
      save({ payments: [...data.payments, { ...item, amount: Number(amount), due: due.getTime(), dom: due.getDate(), monthly }] });
    }
    setName(''); setAmount(''); setForm(null);
  };

  const paid = (p) => Alert.alert(`Mark ${p.name} as paid?`, '', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Paid', onPress: () => (p.monthly ? edit('payments', p.id, { due: nextMonth(p.due, p.dom) }) : drop('payments', p.id)) },
  ]);

  if (form) {
    return (
      <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled">
        {form === 'menu' ? (
          <>
            {['Task', 'Payment', 'Goal'].map((f) => button(f, () => setForm(f)))}
            {button('Note', () => open('Notes'))}
            {button('Document', () => open('Documents'))}
            {button('Reminder', () => open('Tracker'))}
          </>
        ) : (
          <>
            <Text style={st.title}>New {form.toLowerCase()}</Text>
            <TextInput style={st.input} value={name} onChangeText={setName} placeholder="Name" placeholderTextColor="#777" />
            {form === 'Payment' && (
              <>
                <TextInput style={st.input} value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder="Amount in ₹" placeholderTextColor="#777" />
                {button(`Due date: ${due.toLocaleDateString('en-IN')}`, () => setPicking(true))}
                {picking && <DateTimePicker mode="date" value={due} onChange={(e, d) => { setPicking(false); if (e.type === 'set' && d) setDue(d); }} />}
                {link(monthly ? '☑ Repeats every month' : '☐ Repeats every month', () => setMonthly(!monthly))}
              </>
            )}
            {button('Save', add)}
          </>
        )}
        {link('Cancel', () => setForm(null))}
      </ScrollView>
    );
  }

  const hour = new Date().getHours();
  const now = hour * 60 + new Date().getMinutes();
  const upcoming = info.reminders.filter((r) => r.hour * 60 + r.minute > now);
  const expiring = info.docs.filter((d) => d.expiry && daysTo(d.expiry) <= 30);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <Text style={st.hello}>GOOD {hour < 12 ? 'MORNING' : hour < 17 ? 'AFTERNOON' : 'EVENING'} 👋</Text>
        {card('🔥 Discipline', <>
          <Text style={st.day}>Day {info.day}</Text>
          {link(info.marked ? 'Today is marked' : 'Mark today in Tracker', () => open('Tracker'))}
        </>)}
        {card("✅ Today's Tasks", data.tasks.map((t) => (
          <View key={t.id} style={st.row}>
            <Text style={[st.text, t.done && st.done]} onPress={() => edit('tasks', t.id, { done: !t.done })}>{t.done ? '☑' : '☐'}  {t.text}</Text>
            {link('Remove', () => drop('tasks', t.id))}
          </View>
        )))}
        {card('💰 Payments', [...data.payments].sort((a, b) => a.due - b.due).map((p) => (
          <View key={p.id} style={st.row}>
            <Text style={[st.text, daysTo(p.due) <= 0 && { color: '#c83218' }]}>₹{p.amount.toLocaleString('en-IN')} {p.name}{'\n'}{when(daysTo(p.due))}</Text>
            {link('Paid', () => paid(p))}
            {link('Remove', () => drop('payments', p.id))}
          </View>
        )))}
        {card('📄 Documents', expiring.length ? expiring.map((d) => (
          <Text key={d.id} style={st.text}>{d.name}: {daysTo(d.expiry) < 0 ? 'expired' : `expires in ${daysTo(d.expiry)} days`}</Text>
        )) : <Text style={st.text}>Nothing expiring in 30 days</Text>)}
        {card('🎯 Goals', data.goals.map((g) => (
          <View key={g.id} style={st.row}>
            <Text style={st.text}>{g.name}: {g.percent}%</Text>
            {link('−5', () => edit('goals', g.id, { percent: Math.max(0, g.percent - 5) }))}
            {link('+5', () => edit('goals', g.id, { percent: Math.min(100, g.percent + 5) }))}
            {link('Remove', () => drop('goals', g.id))}
          </View>
        )))}
        {card(`📝 Notes (${info.pinned} pinned)`, link('Open notes', () => open('Notes')))}
        {card(`⏰ Reminders (${upcoming.length} upcoming)`, upcoming.map((r, i) => (
          <Text key={i} style={st.text}>{r.hour % 12 || 12}:{String(r.minute).padStart(2, '0')} {r.hour < 12 ? 'AM' : 'PM'}  {r.text}</Text>
        )))}
      </ScrollView>
      <View style={{ padding: 8 }}>{button('+ ADD', () => setForm('menu'))}</View>
    </View>
  );
}

const st = StyleSheet.create({
  page: { padding: 12, gap: 10 },
  hello: { color: NAVY, fontSize: 22, fontWeight: '900' },
  card: { padding: 10, gap: 8, borderWidth: 2, borderColor: '#f0a000', borderRadius: 14, backgroundColor: '#fffdf5' },
  title: { color: NAVY, fontSize: 16, fontWeight: '900' },
  day: { color: NAVY, fontSize: 30, fontWeight: '900' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  text: { flex: 1, color: NAVY, fontWeight: '600' },
  done: { textDecorationLine: 'line-through', opacity: 0.6 },
  link: { color: '#1d5fbf', fontWeight: '700' },
  input: { borderWidth: 1.5, borderColor: NAVY, borderRadius: 8, padding: 10, color: NAVY },
  button: { backgroundColor: NAVY, borderRadius: 8, padding: 12, alignItems: 'center' },
  buttonText: { color: '#ffd329', fontWeight: '800' },
});
