import { useCallback, useEffect, useState } from 'react';
import { Button, StyleSheet, View, useWindowDimensions } from 'react-native';
import { BrandSplash } from './BrandSplash';

export function SplashPreview({ onClose }: { onClose: () => void }) {
  const window = useWindowDimensions();
  const [run, setRun] = useState({ key: 0, mode: 'system' as 'system' | 'static' | 'reduced' | 'failure', slow: false, speed: 1 });
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(true);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    if (!run.slow) return;
    const timer = setTimeout(() => setReady(true), 3000);
    return () => clearTimeout(timer);
  }, [run]);

  const finish = useCallback(() => setVisible(false), []);

  function play(mode: typeof run.mode, slow = false, speed = 1) {
    setReady(mode === 'system' && !slow);
    setVisible(true);
    setRun({ key: run.key + 1, mode, slow, speed });
  }

  return (
    <View style={styles.preview}>
      <View style={[styles.viewport, { width: Math.min(window.width, compact ? 280 : 440) }]}>
        {visible && <BrandSplash key={run.key} mode={run.mode} speed={run.speed} ready={ready}
          size={compact ? 140 : 176} onDone={finish} />}
      </View>
      <View style={styles.controls}>
        <Button title="Replay" onPress={() => play('system')} />
        <Button title="Static" onPress={() => play('static')} />
        <Button title="Reduced motion" onPress={() => play('reduced')} />
        <Button title="Slow startup" onPress={() => play('system', true)} />
        <Button title="Asset failure" onPress={() => play('failure')} />
        <Button title="Half speed" onPress={() => play('system', false, 0.5)} />
        <Button title="Quarter speed" onPress={() => play('system', false, 0.25)} />
        <Button title={compact ? 'Wide viewport' : 'Narrow viewport'} onPress={() => setCompact(value => !value)} />
        <Button title="Close" onPress={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { ...StyleSheet.absoluteFill, zIndex: 20, backgroundColor: '#FAF6EA', alignItems: 'center' },
  viewport: { flex: 1, backgroundColor: '#D9E4DA', marginTop: 32 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 16, paddingBottom: 32 },
});
