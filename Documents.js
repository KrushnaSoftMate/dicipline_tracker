import { useEffect, useState } from 'react';
import { Alert, BackHandler, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Picker from 'expo-document-picker';
import * as FS from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Intent from 'expo-intent-launcher';
import { outside } from './Lock';
import DateTimePicker from '@react-native-community/datetimepicker';

const KEY = 'discipline-documents-v1';
const DIR = FS.documentDirectory + 'docs/';
const NAVY = '#0f1f4b';
const TYPES = ['image/*', 'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
const MAX = 20 * 1024 * 1024;

export default function Documents() {
  const [docs, setDocs] = useState(null);
  const [image, setImage] = useState(null); // the open picture's record
  const [dating, setDating] = useState(null);
  const tile = (useWindowDimensions().width - 24 - 12) / 3;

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
    if (d.type.startsWith('image/')) return setImage(d);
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

  // Share a copy that carries the original file name.
  const share = (d) => run(async () => {
    const folder = FS.cacheDirectory + 'share/';
    await FS.makeDirectoryAsync(folder, { intermediates: true });
    const copy = folder + encodeURIComponent(d.name.replace(/[\/\\]/g, '_'));
    await FS.copyAsync({ from: DIR + d.file, to: copy });
    await Sharing.shareAsync(copy, { mimeType: d.type });
  }, 'Could not share this file');

  const remove = (d) => () => Alert.alert(`Delete ${d.name}?`, '', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: run(async () => {
      await store(docs.filter((x) => x.id !== d.id));
      setImage(null);
      await FS.deleteAsync(DIR + d.file, { idempotent: true });
    }, 'Could not delete this file') },
  ]);

  const button = (label, onPress) => (
    <Pressable style={st.button} onPress={onPress}><Text style={st.buttonText}>{label}</Text></Pressable>
  );

  const actions = (d) => (
    <View style={st.actions}>
      {button('Share', share(d))}
      {button('Download', download(d))}
      {button('Delete', remove(d))}
      {button(d.expiry ? `Expires ${new Date(d.expiry).toLocaleDateString('en-IN')}` : 'Set expiry', () => setDating(d.id))}
      {dating === d.id && (
        <DateTimePicker mode="date" value={new Date(d.expiry || Date.now())} onChange={(e, date) => {
          setDating(null);
          if (e.type !== 'set' || !date) return;
          const expiry = date.getTime();
          run(() => store(docs.map((x) => (x.id === d.id ? { ...x, expiry } : x))), 'Could not save the date')();
          if (image) setImage({ ...d, expiry });
        }} />
      )}
    </View>
  );

  if (image) {
    return (
      <View style={st.page}>
        <Image source={{ uri: DIR + image.file }} style={{ flex: 1 }} resizeMode="contain" />
        <Text style={st.name}>{image.name}</Text>
        {actions(image)}
        {button('Close', () => setImage(null))}
      </View>
    );
  }

  const photos = (docs || []).filter((d) => d.type.startsWith('image/'));
  const files = (docs || []).filter((d) => !d.type.startsWith('image/'));

  return (
    <ScrollView contentContainerStyle={st.page}>
      {docs && button('Upload document', upload)}
      {docs && !docs.length && <Text style={st.empty}>Upload an image, PDF or Word file.</Text>}

      {photos.length > 0 && <Text style={st.heading}>Gallery</Text>}
      <View style={st.gallery}>
        {photos.map((d) => (
          <Pressable key={d.id} onPress={() => setImage(d)} accessibilityLabel={d.name}>
            <Image source={{ uri: DIR + d.file }} resizeMethod="resize" style={{ width: tile, height: tile, borderRadius: 8 }} />
          </Pressable>
        ))}
      </View>

      {files.length > 0 && <Text style={st.heading}>Files</Text>}
      {files.map((d) => {
        const pdf = d.type === 'application/pdf';
        return (
          <View key={d.id} style={st.card}>
            <Pressable style={st.fileRow} onPress={view(d)}>
              <Text style={[st.badge, { backgroundColor: pdf ? '#c83218' : '#1d5fbf' }]}>{pdf ? 'PDF' : 'DOC'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={st.name} numberOfLines={2}>{d.name}</Text>
                <Text style={st.date}>Added {new Date(Number(d.id)).toLocaleDateString()}. Tap to open.</Text>
              </View>
            </Pressable>
            {actions(d)}
          </View>
        );
      })}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  page: { flexGrow: 1, padding: 12, gap: 12 },
  heading: { color: NAVY, fontSize: 18, fontWeight: '900' },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badge: { color: '#fff', fontWeight: '900', paddingVertical: 12, width: 46, textAlign: 'center', borderRadius: 6, overflow: 'hidden' },
  date: { color: '#666', fontSize: 12 },
  card: { borderWidth: 2, borderColor: '#f0a000', borderRadius: 14, padding: 10, gap: 8, backgroundColor: '#fffdf5' },
  name: { color: NAVY, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { backgroundColor: NAVY, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center' },
  buttonText: { color: '#ffd329', fontWeight: '800' },
  empty: { color: NAVY, textAlign: 'center', marginTop: 32 },
});
