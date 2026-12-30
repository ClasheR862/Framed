import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radii, space } from '../theme/tokens';
import { Txt } from '../components/Txt';
import { Button } from '../components/Controls';
import { BackIcon, HeartIcon, SlidersIcon, TrashIcon, SparkIcon } from '../components/Icons';
import { useApp } from '../state/store';
import { useNav } from '../nav/nav';
import { brand } from '../brand';
import { getLook } from '../develop/looks';
import { deletePhotoBytes } from '../lib/storage';
import { forgetEntryPixels } from '../lib/photoSource';

/**
 * The contact sheet: the library, drawn the way a lab returns your film — black sheet,
 * numbered frames, edge label.
 */
export function LibraryScreen() {
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { photos, deletePhoto, toggleFavorite } = useApp();

  const gap = 6;
  const cols = 3;
  const cellW = (Math.min(width, 620) - space.l * 2 - gap * (cols - 1)) / cols;
  const cellH = cellW * 1.33;

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <Pressable testID="library-back" onPress={nav.back} hitSlop={12} style={styles.iconBtn}>
          <BackIcon size={20} color={colors.text} />
        </Pressable>
        <Txt variant="micro" color={colors.textDim}>
          {brand.sheetLabel}
        </Txt>
        <Pressable onPress={() => nav.push({ name: 'settings' })} hitSlop={12} style={styles.iconBtn}>
          <SlidersIcon size={18} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: space.l, paddingBottom: insets.bottom + 40 }}>
        <View style={styles.sheetHead}>
          <Txt variant="title" style={{ fontSize: 24 }}>
            Contact sheet
          </Txt>
          <Txt variant="micro" color={colors.textDim}>
            {photos.length} {photos.length === 1 ? 'FRAME' : 'FRAMES'}
          </Txt>
        </View>

        {photos.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyMark}>
              <SparkIcon size={26} />
            </View>
            <Txt variant="body" color={colors.textDim} style={{ textAlign: 'center', marginTop: space.l }}>
              Nothing developed yet. Point the camera at something and tap ✦ — the scan will find the frame.
            </Txt>
            <Button label="Open the camera" onPress={() => nav.replace({ name: 'camera' })} style={{ marginTop: space.l }} />
          </View>
        ) : (
          <View style={[styles.grid, { gap }]}>
            {photos.map((p, i) => {
              const look = getLook(p.recipe.lookId);
              return (
                <View key={p.id} style={{ width: cellW }}>
                  <Pressable testID={`photo-${p.id}`} onPress={() => nav.push({ name: 'develop', photoId: p.id })}>
                    <View style={[styles.cell, { width: cellW, height: cellH }]}>
                      <Image source={{ uri: p.thumbUri ?? p.uri }} style={styles.thumb} resizeMode="cover" />
                      <View style={styles.frameNo}>
                        <Txt variant="micro" color={colors.amber} style={{ fontSize: 8 }}>
                          ▶ {String(photos.length - i).padStart(2, '0')}
                        </Txt>
                      </View>
                    </View>
                  </Pressable>
                  <View style={styles.cellMeta}>
                    <Txt variant="micro" color={colors.textFaint} style={{ fontSize: 8, flexShrink: 1 }} numberOfLines={1}>
                      {look.name}
                    </Txt>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Pressable onPress={() => toggleFavorite(p.id)} hitSlop={8}>
                        <HeartIcon size={12} color={p.favorite ? colors.yellow : colors.textFaint} filled={p.favorite} />
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          forgetEntryPixels(p.id);
                          deletePhoto(p.id);
                          void deletePhotoBytes(p.id);
                        }}
                        hitSlop={8}
                      >
                        <TrashIcon size={12} color={colors.textFaint} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#08080A' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.l,
    paddingBottom: space.s,
  },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: space.l,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { backgroundColor: '#141416', borderRadius: 3, overflow: 'hidden' },
  thumb: { width: '100%', height: '100%' },
  frameNo: { position: 'absolute', left: 4, top: 3, backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 3, borderRadius: 2 },
  cellMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 3, marginBottom: 12 },
  empty: { alignItems: 'center', paddingTop: 70, paddingHorizontal: space.l },
  emptyMark: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
