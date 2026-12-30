import { useEffect, useState } from 'react';
import { Alert, BackHandler, FlatList, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Picker from 'expo-document-picker';
import * as FS from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Intent from 'expo-intent-launcher';
import { outside } from './Lock';

const KEY = 'discipline-documents-v1';
const DIR = FS.documentDirectory + 'docs/';
const NAVY = '#0f1f4b';
const TYPES = ['image/*', 'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
const MAX = 20 * 1024 * 1024;

export default function Documents() {
  const [docs, setDocs] = useState(null);
  const [image, setImage] = useState(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((s) => setDocs(s ? JSON.parse(s) : []))
      .catch(() => Alert.alert('Could not load documents', 'Close the app and open it again.'));
  }, []);

  useEffect(() => {
    if (!image) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (setImage(null), true));
    return () => sub.remove();
  }, [image]);

  const store = async (next) => {
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    setDocs(next);
  };

  const run = (job, message) => async () => {
    try { await job(); } catch { Alert.alert(message); }
  };

  const upload = run(async () => {
    const result = await outside(() => Picker.getDocumentAsync({ type: TYPES, copyToCacheDirectory: true }));
    if (result.canceled) return;
    const file = result.assets[0];
    if (file.size > MAX) return Alert.alert('File too large', 'Choose a file under 20 MB.');
    const id = String(Date.now());
    const ext = file.name.includes('.') ? '.' + file.name.split('.').pop().toLowerCase() : '';
    await FS.makeDirectoryAsync(DIR, { intermediates: true });
    await FS.copyAsync({ from: file.uri, to: DIR + id + ext });
    await store([{ id, name: file.name, file: id + ext, type: file.mimeType || 'application/octet-stream' }, ...docs]);
  }, 'Could not add this file');

  const view = (d) => run(async () => {
    const uri = DIR + d.file;
    if (d.type.startsWith('image/')) return setImage(uri);
    if (Platform.OS !== 'android') return Sharing.shareAsync(uri, { mimeType: d.type });
    await Intent.startActivityAsync('android.intent.action.VIEW', {
      data: await FS.getContentUriAsync(uri), type: d.type, flags: 1,
    });
  }, 'Could not open. Install a PDF or Word viewer app and try again.');

  const download = (d) => run(async () => {
    const uri = DIR + d.file;
    // iPhone: the share sheet has "Save to Files"
    if (Platform.OS !== 'android') return Sharing.shareAsync(uri, { mimeType: d.type });
    const SAF = FS.StorageAccessFramework;
    const folder = await outside(() => SAF.requestDirectoryPermissionsAsync());
    if (!folder.granted) return;
    const target = await SAF.createFileAsync(folder.directoryUri, d.name.replace(/\.[^.]+$/, ''), d.type);
    const content = await FS.readAsStringAsync(uri, { encoding: 'base64' });
    await FS.writeAsStringAsync(target, content, { encoding: 'base64' });
    Alert.alert('Downloaded', d.name);
  }, 'Could not download this file');

  const remove = (d) => () => Alert.alert(`Delete ${d.name}?`, '', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: run(async () => {
      await store(docs.filter((x) => x.id !== d.id));
      await FS.deleteAsync(DIR + d.file, { idempotent: true });
    }, 'Could not delete this file') },
  ]);

  const button = (label, onPress) => (
    <Pressable style={st.button} onPress={onPress}><Text style={st.buttonText}>{label}</Text></Pressable>
  );

  if (image) {
    return (
      <View style={st.page}>
        <Image source={{ uri: image }} style={{ flex: 1 }} resizeMode="contain" />
        {button('Close', () => setImage(null))}
      </View>
    );
  }

  return (
    <View style={st.page}>
      {docs && button('Upload document', upload)}
      <FlatList data={docs || []} keyExtractor={(d) => d.id} contentContainerStyle={{ gap: 8 }}
        ListEmptyComponent={docs && <Text style={st.empty}>Upload an image, PDF or Word file.</Text>}
        renderItem={({ item: d }) => (
          <View style={st.card}>
            <Text style={st.name}>{d.name}</Text>
            <View style={st.actions}>
              {button('View', view(d))}
              {button('Download', download(d))}
              {button('Delete', remove(d))}
            </View>
          </View>
        )} />
    </View>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, padding: 12, gap: 12 },
  card: { borderWidth: 2, borderColor: '#f0a000', borderRadius: 14, padding: 10, gap: 8, backgroundColor: '#fffdf5' },
  name: { color: NAVY, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 8 },
  button: { backgroundColor: NAVY, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center' },
  buttonText: { color: '#ffd329', fontWeight: '800' },
  empty: { color: NAVY, textAlign: 'center', marginTop: 32 },
});
