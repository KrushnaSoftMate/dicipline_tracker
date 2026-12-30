import { useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Auth from 'expo-local-authentication';

let picking = false; // the app's own file pickers must not lock it
export async function outside(job) {
  picking = true;
  try { return await job(); } finally { picking = false; }
}

export default function Lock() {
  const [locked, setLocked] = useState(true);
  const busy = useRef(false);

  const unlock = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      // A phone with no screen lock has nothing to check against.
      if ((await Auth.getEnrolledLevelAsync()) === Auth.SecurityLevel.NONE) return setLocked(false);
      const result = await Auth.authenticateAsync({ promptMessage: 'Unlock Discipline Tracker' });
      if (result.success) setLocked(false);
    } catch {
      // stay locked; the button tries again
    } finally {
      busy.current = false;
    }
  };

  useEffect(() => {
    unlock();
    let wasAway = false;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' && !busy.current && !picking) {
        wasAway = true;
        Keyboard.dismiss();
        setLocked(true);
      }
      if (state === 'active' && wasAway) {
        wasAway = false;
        unlock();
      }
    });
    return () => sub.remove();
  }, []);

  if (!locked) return null;
  return (
    <View style={st.cover}>
      <Text style={st.title}>॥ जय श्री राम ॥</Text>
      <Pressable style={st.button} onPress={unlock}>
        <Text style={st.text}>Unlock</Text>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, zIndex: 10, elevation: 10, backgroundColor: '#fffaf0', alignItems: 'center', justifyContent: 'center', gap: 24 },
  title: { color: '#c83218', fontSize: 28, fontWeight: '800' },
  button: { backgroundColor: '#0f1f4b', borderRadius: 10, paddingVertical: 14, paddingHorizontal: 40 },
  text: { color: '#ffd329', fontWeight: '800', fontSize: 16 },
});
