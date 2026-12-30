import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'discipline-mala-v1';
const NAVY = '#0f1f4b';

export default function Mala() {
  const [m, setM] = useState(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((s) => setM(s ? JSON.parse(s) : { count: 0, malas: 0 }))
      .catch(() => Alert.alert('Could not load your mala count', 'Reopen the app.'));
  }, []);

  if (!m) return null;

  const save = (next) => {
    setM(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => Alert.alert('Not saved', 'Please free some phone storage.'));
  };

  const tap = () => {
    if (m.count < 107) return save({ ...m, count: m.count + 1 });
    Vibration.vibrate(700);
    save({ count: 0, malas: m.malas + 1 });
  };

  return (
    <View style={st.box}>
      <Text style={st.title}>📿 Mala Jap</Text>
      <Pressable style={st.bead} onPress={tap} accessibilityLabel={`Count jap, ${m.count} of 108`}>
        <Text style={st.count}>{m.count}</Text>
        <Text style={st.of}>of 108</Text>
      </Pressable>
      <Text style={st.total}>Malas completed: {m.malas}</Text>
      <Pressable hitSlop={10} onPress={() => save({ ...m, count: 0 })}>
        <Text style={st.restart}>Restart this mala</Text>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  box: { margin: 8, padding: 8, gap: 8, alignItems: 'center', borderWidth: 2, borderColor: '#f0a000', borderRadius: 14, backgroundColor: '#fffdf5' },
  title: { alignSelf: 'stretch', backgroundColor: NAVY, color: '#fff', fontWeight: '800', textAlign: 'center', padding: 6, borderRadius: 14, overflow: 'hidden' },
  bead: { width: 150, height: 150, borderRadius: 75, borderWidth: 6, borderColor: '#f59300', backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center' },
  count: { color: '#ffd329', fontSize: 48, fontWeight: '900' },
  of: { color: '#fff' },
  total: { color: NAVY, fontWeight: '800' },
  restart: { color: '#c83218', fontWeight: '700' },
});
