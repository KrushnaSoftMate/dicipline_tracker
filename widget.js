import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FlexWidget, TextWidget, requestWidgetUpdate } from 'react-native-android-widget';

export async function summary() {
  const [t, h] = await Promise.all(['discipline-tracker-v1', 'discipline-home-v1']
    .map((k) => AsyncStorage.getItem(k).then((s) => (s ? JSON.parse(s) : {}))));
  const today = new Date().toDateString();
  const days = t.days || {};
  const count = Object.values(days).filter(Boolean).length;
  const marked = Object.entries(t.markedOn || {}).some(([d, on]) => on === today && days[d]);
  return { day: Math.min(365, marked ? count : count + 1), marked, tasks: (h.tasks || []).filter((x) => !x.done).length };
}

// Counts only: the widget is visible without unlocking the app.
export async function renderWidget() {
  const s = await summary();
  const line = (text, color = '#ffffff', fontSize = 15) => <TextWidget text={text} style={{ color, fontSize }} />;
  return (
    <FlexWidget clickAction="OPEN_APP" style={{ height: 'match_parent', width: 'match_parent', backgroundColor: '#0f1f4b', borderRadius: 16, padding: 14, justifyContent: 'center' }}>
      {line(`🔥 Day ${s.day}`, '#ffd329', 24)}
      {line(s.marked ? 'Today is marked' : 'Today is not marked yet')}
      {line(`✅ Tasks left: ${s.tasks}`)}
    </FlexWidget>
  );
}

export function refreshWidget() {
  if (Platform.OS !== 'android') return;
  requestWidgetUpdate({ widgetName: 'Today', renderWidget, widgetNotFound: () => {} })?.catch(() => {});
}
