import { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, FlatList, Image, Platform, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Picker from 'expo-document-picker';
import * as FS from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Intent from 'expo-intent-launcher';
import { outside } from './Lock';

export const CHAT_KEY = 'discipline-chat-v1';
const DIR = FS.documentDirectory + 'chat/';
const NAVY = '#0f1f4b';
const TYPES = ['image/*', 'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];

export default function Chat() {
  const [list, setList] = useState(null); // newest first
  const [draft, setDraft] = useState('');
  const [image, setImage] = useState(null);
  const latest = useRef([]);

  const save = (next) => {
    latest.current = next;
    setList(next);
    AsyncStorage.setItem(CHAT_KEY, JSON.stringify(next)).catch(() => Alert.alert('Not saved', 'Please free some phone storage.'));
  };

  useEffect(() => {
    (async () => {
      const saved = await AsyncStorage.getItem(CHAT_KEY);
      if (saved) {
        latest.current = JSON.parse(saved);
        return setList(latest.current);
      }
      // first visit: bring the earlier notes into the chat
      const home = JSON.parse((await AsyncStorage.getItem('discipline-home-v1')) || '{}');
      const old = home.notes || (home.note ? [{ id: '1', text: home.note, pinned: true }] : []);
      save(old.filter((n) => n.text).map((n) => ({ ...n, time: Date.now() })));
    })().catch(() => Alert.alert('Could not load notes', 'Close the app and open it again.'));
  }, []);

  useEffect(() => {
    if (!image) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (setImage(null), true));
    return () => sub.remove();
  }, [image]);

  const send = () => {
    if (!draft.trim()) return;
    save([{ id: String(Date.now()), text: draft.trim(), time: Date.now() }, ...latest.current]);
    setDraft('');
  };

  const attach = async () => {
    try {
      const result = await outside(() => Picker.getDocumentAsync({ type: TYPES, multiple: true, copyToCacheDirectory: true }));
      if (result.canceled) return;
      await FS.makeDirectoryAsync(DIR, { intermediates: true });
      for (const [i, f] of result.assets.entries()) {
        if (f.size > 20 * 1024 * 1024) { Alert.alert('File too large', `${f.name} is over 20 MB.`); continue; }
        const id = `${Date.now()}-${i}`;
        const file = `${id}-${encodeURIComponent(f.name).slice(-80).replace(/%/g, '_')}`;
        await FS.copyAsync({ from: f.uri, to: DIR + file });
        save([{ id, file, name: f.name, mime: f.mimeType || 'application/octet-stream', time: Date.now() }, ...latest.current]);
      }
    } catch { Alert.alert('Could not attach this file'); }
  };

  const open = async (m) => {
    if (!m.file) return;
    if (m.mime.startsWith('image/')) return setImage(m);
    try {
      if (Platform.OS !== 'android') return await Sharing.shareAsync(DIR + m.file, { mimeType: m.mime });
      await Intent.startActivityAsync('android.intent.action.VIEW', { data: await FS.getContentUriAsync(DIR + m.file), type: m.mime, flags: 1 });
    } catch { Alert.alert('Could not open', 'Install a PDF or Word viewer app and try again.'); }
  };

  const menu = (m) => Alert.alert(m.name || 'Note', '', [
    { text: m.pinned ? 'Unpin' : 'Pin', onPress: () => save(latest.current.map((x) => (x.id === m.id ? { ...x, pinned: !x.pinned } : x))) },
    { text: 'Share', onPress: () => (m.file ? Sharing.shareAsync(DIR + m.file, { mimeType: m.mime }) : Share.share({ message: m.text }))
      .catch(() => Alert.alert('Could not share')) },
    { text: 'Delete', style: 'destructive', onPress: () => {
      save(latest.current.filter((x) => x.id !== m.id));
      if (m.file) FS.deleteAsync(DIR + m.file, { idempotent: true }).catch(() => {});
    } },
  ], { cancelable: true });

  if (image) {
    return (
      <View style={st.page}>
        <Image source={{ uri: DIR + image.file }} style={{ flex: 1 }} resizeMode="contain" />
        <Pressable style={st.send} onPress={() => setImage(null)}><Text style={st.sendText}>Close</Text></Pressable>
      </View>
    );
  }
  if (!list) return null;

  return (
    <View style={st.page}>
      {list.length === 0 && <Text style={st.hint}>Send yourself a note, photo or document. Long-press a message to pin, share or delete it.</Text>}
      <FlatList inverted data={list} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 10, gap: 8 }}
        renderItem={({ item: m }) => (
          <Pressable style={st.bubble} onPress={() => open(m)} onLongPress={() => menu(m)}>
            {m.file && m.mime.startsWith('image/') && <Image source={{ uri: DIR + m.file }} resizeMethod="resize" style={st.photo} />}
            {m.file && !m.mime.startsWith('image/') && <Text style={st.text}>📄 {m.name}</Text>}
            {!!m.text && <Text style={st.text}>{m.text}</Text>}
            <Text style={st.time}>{m.pinned ? '📌 ' : ''}{new Date(m.time).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</Text>
          </Pressable>
        )} />
      <View style={st.bar}>
        <Pressable onPress={attach} hitSlop={8} accessibilityLabel="Attach image or document"><Text style={{ fontSize: 24 }}>📎</Text></Pressable>
        <TextInput style={st.input} value={draft} onChangeText={setDraft} multiline placeholder="Message yourself" placeholderTextColor="#777" />
        <Pressable style={st.send} onPress={send}><Text style={st.sendText}>Send</Text></Pressable>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#efe7d8' },
  hint: { textAlign: 'center', color: NAVY, padding: 24 },
  bubble: { alignSelf: 'flex-end', maxWidth: '80%', backgroundColor: '#dcf8c6', borderRadius: 12, borderTopRightRadius: 2, padding: 8, gap: 4 },
  photo: { width: 220, height: 220, borderRadius: 8 },
  text: { color: '#111b21', fontSize: 16 },
  time: { alignSelf: 'flex-end', color: '#667781', fontSize: 11 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8 },
  input: { flex: 1, maxHeight: 110, backgroundColor: '#fff', borderRadius: 22, paddingHorizontal: 14, paddingVertical: 8, color: NAVY },
  send: { backgroundColor: NAVY, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12, alignItems: 'center' },
  sendText: { color: '#ffd329', fontWeight: '800' },
});
