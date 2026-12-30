import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radii, space } from '../theme/tokens';
import { Txt } from '../components/Txt';
import { Button, Sheet } from '../components/Controls';
import { BackIcon, CheckIcon, CloseIcon, HeartIcon, SearchIcon } from '../components/Icons';
import { PoseFigure } from '../poses/PoseFigure';
import { POSE_COUNT, moodCounts, searchPoses, getPose } from '../poses/library';
import { FRAMING_LABEL, MOODS, type Mood, type Pose } from '../poses/types';
import { useApp } from '../state/store';
import { useNav } from '../nav/nav';
import { brand } from '../brand';

const moodLabel = (m: Mood) => MOODS.find((x) => x.id === m)?.label ?? m;

/**
 * The pose library: a contact sheet of skeletons. Every card is a body, a crop
 * and a side; tapping one opens the cues and puts the shape in the viewfinder.
 */
export function PosesScreen() {
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { favoritePoses, togglePoseFavorite, activePoseId, setActivePose } = useApp();

  const [query, setQuery] = useState('');
  const [mood, setMood] = useState<Mood | 'all'>('all');
  const [savedOnly, setSavedOnly] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const counts = useMemo(() => moodCounts(), []);
  const results = useMemo(
    () => searchPoses(query, { mood, saved: favoritePoses, savedOnly }),
    [query, mood, favoritePoses, savedOnly],
  );

  const cols = 2;
  const gap = space.m;
  const sheetW = Math.min(width, 720);
  const cellW = (sheetW - space.l * 2 - gap) / cols;

  const openPose = getPose(openId);

  const usePose = (pose: Pose) => {
    setActivePose(pose.id);
    setOpenId(null);
    if (nav.canGoBack) nav.back();
    else nav.replace({ name: 'camera' });
  };

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <Pressable testID="poses-back" onPress={nav.back} hitSlop={12} style={styles.iconBtn}>
          <BackIcon size={20} color={colors.text} />
        </Pressable>
        <Txt variant="micro" color={colors.textDim}>
          {brand.upper} · POSES
        </Txt>
        <Pressable
          testID="poses-saved"
          onPress={() => setSavedOnly((v) => !v)}
          hitSlop={12}
          style={styles.iconBtn}
        >
          <HeartIcon size={17} color={savedOnly ? colors.yellow : colors.text} filled={savedOnly} />
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: space.l, paddingTop: space.s }}>
        <View style={styles.searchRow}>
          <SearchIcon size={15} color={colors.textDim} />
          <TextInput
            testID="poses-search"
            value={query}
            onChangeText={setQuery}
            placeholder="Search: hands, café, night, close…"
            placeholderTextColor={colors.textFaint}
            style={styles.input}
            autoCorrect={false}
            returnKeyType="search"
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={10}>
              <CloseIcon size={14} color={colors.textDim} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: space.l, paddingVertical: space.m, gap: space.s }}
        style={{ flexGrow: 0 }}
      >
        <Chip label={`All · ${POSE_COUNT}`} active={mood === 'all' && !savedOnly} onPress={() => { setMood('all'); setSavedOnly(false); }} />
        <Chip label={`Saved · ${favoritePoses.length}`} active={savedOnly} onPress={() => setSavedOnly((v) => !v)} />
        {MOODS.map((m) => (
          <Chip
            key={m.id}
            label={`${m.label} · ${counts[m.id] ?? 0}`}
            active={mood === m.id && !savedOnly}
            onPress={() => { setMood(m.id); setSavedOnly(false); }}
          />
        ))}
      </ScrollView>

      <FlatList
        data={results}
        keyExtractor={(p) => p.id}
        numColumns={cols}
        initialNumToRender={8}
        windowSize={7}
        removeClippedSubviews
        contentContainerStyle={{ paddingHorizontal: space.l, paddingBottom: insets.bottom + 32, gap }}
        columnWrapperStyle={{ gap }}
        ListHeaderComponent={
          <View style={styles.listHead}>
            <Txt variant="title" style={{ fontSize: 26 }}>
              {savedOnly ? 'Saved poses' : mood === 'all' ? 'Every pose' : moodLabel(mood as Mood)}
            </Txt>
            <Txt variant="micro" color={colors.textDim}>
              {results.length} {results.length === 1 ? 'POSE' : 'POSES'}
            </Txt>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Txt variant="body" color={colors.textDim} style={{ textAlign: 'center' }}>
              {savedOnly ? 'Nothing saved yet. Tap the heart on any pose.' : 'No pose matches that. Try “wall”, “night” or “jump”.'}
            </Txt>
          </View>
        }
        renderItem={({ item }) => {
          const saved = favoritePoses.includes(item.id);
          const inUse = activePoseId === item.id;
          return (
            <Pressable
              testID={`pose-${item.id}`}
              onPress={() => setOpenId(item.id)}
              style={({ pressed }) => [
                styles.card,
                { width: cellW },
                inUse && styles.cardActive,
                pressed && { opacity: 0.82 },
              ]}
            >
              <View style={styles.figureWrap}>
                <PoseFigure pose={item} width={cellW * 0.62} height={cellW * 0.83} color={inUse ? colors.yellow : colors.cream} />
              </View>
              <Pressable
                onPress={() => togglePoseFavorite(item.id)}
                hitSlop={12}
                style={styles.heart}
                testID={`pose-heart-${item.id}`}
              >
                <HeartIcon size={14} color={saved ? colors.yellow : colors.textFaint} filled={saved} />
              </Pressable>
              <Txt variant="caption" numberOfLines={2} style={{ marginTop: 2 }}>
                {item.name}
              </Txt>
              <View style={styles.cardFoot}>
                <Txt variant="micro" color={colors.textDim} style={{ fontSize: 8 }}>
                  {FRAMING_LABEL[item.framing]}
                </Txt>
                <Txt variant="micro" color={inUse ? colors.yellow : colors.textFaint} style={{ fontSize: 8 }}>
                  {inUse ? 'IN USE' : moodLabel(item.mood)}
                </Txt>
              </View>
            </Pressable>
          );
        }}
      />

      <Sheet visible={!!openPose} onClose={() => setOpenId(null)} title={openPose ? FRAMING_LABEL[openPose.framing] : undefined}>
        {openPose ? (
          <View>
            <View style={styles.detailHead}>
              <View style={styles.detailFigure}>
                <PoseFigure pose={openPose} width={96} height={128} color={colors.yellow} showJoints />
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="label" color={colors.yellow}>
                  {moodLabel(openPose.mood)}
                </Txt>
                <Txt variant="title" style={{ fontSize: 21, marginTop: 4 }}>
                  {openPose.name}
                </Txt>
                <Txt variant="caption" color={colors.textDim} style={{ marginTop: 6 }}>
                  {FRAMING_LABEL[openPose.framing]} · {openPose.settings.map((s) => s).join(' · ')}
                </Txt>
                <Pressable onPress={() => togglePoseFavorite(openPose.id)} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 6 }}>
                  <HeartIcon size={14} color={favoritePoses.includes(openPose.id) ? colors.yellow : colors.textDim} filled={favoritePoses.includes(openPose.id)} />
                  <Txt variant="micro" color={colors.textDim}>
                    {favoritePoses.includes(openPose.id) ? 'SAVED' : 'SAVE THIS POSE'}
                  </Txt>
                </Pressable>
              </View>
            </View>

            <ScrollView style={{ maxHeight: 230 }} contentContainerStyle={{ paddingVertical: space.m }}>
              {openPose.cues.map((cue, i) => (
                <View key={cue} style={styles.cueRow}>
                  <View style={styles.cueNum}>
                    <Txt variant="micro" color={colors.black} style={{ fontSize: 9 }}>
                      {i + 1}
                    </Txt>
                  </View>
                  <Txt variant="body" color={colors.text} style={{ flex: 1, fontSize: 14 }}>
                    {cue}
                  </Txt>
                </View>
              ))}
            </ScrollView>

            <Button
              label={activePoseId === openPose.id ? 'Already in the viewfinder' : 'Use in camera'}
              onPress={() => usePose(openPose)}
              icon={activePoseId === openPose.id ? <CheckIcon size={15} color={colors.black} /> : undefined}
            />
            {activePoseId === openPose.id ? (
              <Button label="Remove from camera" variant="ghost" onPress={() => { setActivePose(null); setOpenId(null); }} style={{ marginTop: space.s }} />
            ) : null}
            <Button label="Close" variant="ghost" onPress={() => setOpenId(null)} style={{ marginTop: space.s }} />
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Txt variant="micro" color={active ? colors.black : colors.textDim} style={{ fontSize: 9 }}>
        {label}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.black },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.l,
    paddingBottom: space.s,
  },
  iconBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    backgroundColor: colors.blackSoft,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.pill,
    paddingHorizontal: space.m,
    height: 40,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    paddingVertical: 0,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.yellow, borderColor: colors.yellow },
  listHead: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingBottom: space.s,
  },
  card: {
    backgroundColor: colors.blackSoft,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.m,
    padding: space.s + 2,
  },
  cardActive: { borderColor: colors.yellow },
  figureWrap: { alignItems: 'center', justifyContent: 'center', height: 118 },
  heart: { position: 'absolute', top: 8, right: 8, padding: 2 },
  cardFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 5 },
  empty: { paddingVertical: space.xxl, alignItems: 'center' },
  detailHead: { flexDirection: 'row', gap: space.l },
  detailFigure: {
    width: 108,
    height: 140,
    borderRadius: radii.m,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.blackSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cueRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.m, paddingVertical: 6 },
  cueNum: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.yellow,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
});
