import React, { useMemo, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  View,
  type SectionListData,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBar, Badge, Button, Card, Divider, Icon, Sheet } from '@/components/ui';
import {
  DATASET_ATTRIBUTIONS,
  FONT_ATTRIBUTIONS,
  getPackageLicenseText,
  getServiceAttributions,
  ICON_ATTRIBUTIONS,
  MODEL_ATTRIBUTIONS,
  PACKAGE_LICENSES,
  PHOTO_ATTRIBUTIONS,
} from '@/constants/attributions';
import { FEATURES } from '@/constants/features';
import { fontScaleLimits, layoutSpacing, useTheme } from '@/theme';

export interface LicensesScreenProps {
  onBack?: () => void;
  testID?: string;
}

type SectionKey = 'models' | 'datasets' | 'photos' | 'fonts' | 'icons' | 'services' | 'packages';

interface LicenseListItem {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly license: string;
  readonly author?: string;
  readonly version?: string;
  readonly url?: string;
  readonly modifications?: string;
  readonly fullText: string;
  readonly isSpdxFallback?: boolean;
}

interface LicenseSection {
  readonly key: SectionKey;
  readonly title: string;
  readonly note?: string;
  readonly data: readonly LicenseListItem[];
}

/**
 * Offline "Licenses and attributions" screen (`/licenses`, #220).
 * Renders bundled datasets, photos, fonts, icons, enabled data services, and
 * open-source dependencies in a virtualized SectionList; tapping any entry opens
 * its full notice or license text without network access.
 */
export function LicensesScreen({
  onBack,
  testID = 'licenses-screen',
}: LicensesScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const [selected, setSelected] = useState<LicenseListItem | null>(null);

  const missingSet = useMemo(() => new Set(PACKAGE_LICENSES.missingText), []);
  const weatherEnabled = FEATURES.weather;
  const ndviEnabled = FEATURES.ndvi;
  const onlineMapTilesEnabled = FEATURES.onlineMapTiles;

  const sections = useMemo<LicenseSection[]>(() => {
    const modelItems: LicenseListItem[] = MODEL_ATTRIBUTIONS.map((item) => ({
      id: item.id,
      title: item.name,
      subtitle: item.copyright,
      license: item.license,
      author: item.copyright,
      url: item.url,
      modifications: item.modifications,
      fullText: item.licenseText,
    }));

    const datasetItems: LicenseListItem[] = DATASET_ATTRIBUTIONS.map((item) => ({
      id: item.id,
      title: item.name,
      subtitle: `${t(`crops.${item.crop}`)} · ${item.authors}`,
      license: item.license,
      author: item.authors,
      url: item.url,
      modifications: item.modifications,
      fullText: `${item.name}\n${item.authors}\n\n${item.license}${item.licenseUrl ? ` (${item.licenseUrl})` : ''}\n${item.url}\n\n${item.modifications}`,
    }));

    const photoItems: LicenseListItem[] = PHOTO_ATTRIBUTIONS.map((item) => ({
      id: `photo-${item.id}`,
      title: item.title,
      subtitle: item.author,
      license: item.license,
      author: item.author,
      ...(item.source ? { url: item.source } : {}),
      modifications: item.modifications,
      fullText: `${item.title} — ${item.author}\n${item.license}${item.source ? `\n${item.source}` : ''}\n\n${item.modifications}`,
    }));

    const fontItems: LicenseListItem[] = FONT_ATTRIBUTIONS.map((item) => ({
      id: item.id,
      title: item.name,
      subtitle: item.notice,
      license: item.license,
      author: item.notice,
      url: item.url,
      fullText: item.licenseText,
    }));

    const iconItems: LicenseListItem[] = ICON_ATTRIBUTIONS.map((item) => ({
      id: item.id,
      title: item.name,
      subtitle: item.author,
      license: item.license,
      author: item.author,
      ...(item.url ? { url: item.url } : {}),
      fullText: item.licenseText,
    }));

    const serviceItems: LicenseListItem[] = getServiceAttributions().map((item) => ({
      id: item.id,
      title: item.name,
      subtitle: item.attribution,
      license: item.license,
      author: item.attribution,
      ...(item.url ? { url: item.url } : {}),
      fullText: `${item.name}\n${item.attribution}\n${item.license}${item.licenseUrl ? ` (${item.licenseUrl})` : ''}${item.url ? `\n${item.url}` : ''}`,
    }));

    const packageItems: LicenseListItem[] = PACKAGE_LICENSES.packages.map((pkg) => {
      const key = `${pkg.name}@${pkg.version}`;
      return {
        id: `pkg-${key}`,
        title: pkg.name,
        subtitle: pkg.author ? `v${pkg.version} · ${pkg.author}` : `v${pkg.version}`,
        license: pkg.license,
        ...(pkg.author ? { author: pkg.author } : {}),
        version: pkg.version,
        ...(pkg.url ? { url: pkg.url } : {}),
        fullText: getPackageLicenseText(pkg),
        isSpdxFallback: missingSet.has(key),
      };
    });

    const list: LicenseSection[] = [
      {
        key: 'models',
        title: t('licenses.sections.models'),
        data: modelItems,
      },
      {
        key: 'datasets',
        title: t('licenses.sections.datasets'),
        note: t('licenses.datasetsNote'),
        data: datasetItems,
      },
      {
        key: 'photos',
        title: t('licenses.sections.photos'),
        note: t('licenses.photosNote'),
        data: photoItems,
      },
      {
        key: 'fonts',
        title: t('licenses.sections.fonts'),
        data: fontItems,
      },
      {
        key: 'icons',
        title: t('licenses.sections.icons'),
        data: iconItems,
      },
    ];

    if (serviceItems.length > 0) {
      list.push({
        key: 'services',
        title: t('licenses.sections.services'),
        data: serviceItems,
      });
    }

    list.push({
      key: 'packages',
      title: t('licenses.sections.packages'),
      data: packageItems,
    });

    return list;
  }, [missingSet, ndviEnabled, onlineMapTilesEnabled, t, weatherEnabled]);

  const openSelectedUrl = () => {
    if (!selected?.url) return;
    Linking.openURL(selected.url).catch(() => undefined);
  };

  const renderSectionHeader = ({
    section,
  }: {
    section: SectionListData<LicenseListItem, LicenseSection>;
  }) => (
    <View style={[styles.sectionHeader, { backgroundColor: theme.colors.background }]}>
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={fontScaleLimits.heading}
        style={[theme.typography.sectionTitle, { color: theme.colors.textPrimary }]}
        testID={`license-section-${section.key}`}
      >
        {section.title}
      </Text>
      {section.note ? (
        <Text
          maxFontSizeMultiplier={fontScaleLimits.body}
          style={[
            theme.typography.caption,
            styles.sectionNote,
            { color: theme.colors.textSecondary },
          ]}
          testID={`license-section-note-${section.key}`}
        >
          {section.note}
        </Text>
      ) : null}
    </View>
  );

  const renderItem = ({ item }: { item: LicenseListItem }) => (
    <Pressable
      onPress={() => setSelected(item)}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${item.license}`}
      accessibilityHint={t('licenses.viewDetailsHint')}
      android_ripple={{ color: theme.colors.hairline }}
      style={[
        styles.row,
        {
          minHeight: theme.spacing.massive,
          borderBottomWidth: layoutSpacing.hairlineWidth,
          borderBottomColor: theme.colors.hairline,
        },
      ]}
      testID={`license-item-${item.id}`}
    >
      <View style={styles.rowText}>
        <Text
          maxFontSizeMultiplier={fontScaleLimits.body}
          style={[theme.typography.itemTitle, { color: theme.colors.textPrimary }]}
        >
          {item.title}
        </Text>
        <Text
          numberOfLines={2}
          maxFontSizeMultiplier={fontScaleLimits.body}
          style={[
            theme.typography.cardBody,
            styles.rowSubtitle,
            { color: theme.colors.textSecondary },
          ]}
        >
          {item.subtitle}
        </Text>
      </View>
      <View style={styles.rowTrailing}>
        <Badge label={item.license} variant="neutral" size="sm" />
        <Icon name="chevron-right" size={18} color={theme.colors.textTertiary} />
      </View>
    </Pressable>
  );

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      testID={testID}
    >
      <AppBar
        title={t('licenses.title')}
        titleTestID="licenses-title"
        onBack={onBack}
        backTestID="licenses-back-btn"
      />

      <SectionList<LicenseListItem, LicenseSection>
        sections={sections}
        keyExtractor={(item) => item.id}
        renderSectionHeader={renderSectionHeader}
        renderItem={renderItem}
        stickySectionHeadersEnabled={false}
        initialNumToRender={30}
        maxToRenderPerBatch={15}
        windowSize={7}
        ListHeaderComponent={
          <Card variant="tonal" style={styles.introCard} testID="licenses-intro-card">
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[theme.typography.cardBody, { color: theme.colors.textSecondary }]}
            >
              {t('licenses.intro')}
            </Text>
          </Card>
        }
        contentContainerStyle={[
          styles.listContent,
          {
            paddingHorizontal: layoutSpacing.screenHorizontal,
            paddingTop: layoutSpacing.scrollTop,
            paddingBottom: layoutSpacing.scrollBottom,
          },
        ]}
        testID="licenses-list"
      />

      <Sheet
        visible={selected !== null}
        onClose={() => setSelected(null)}
        {...(selected ? { title: selected.title } : {})}
        testID="license-detail-sheet"
      >
        {selected ? (
          <ScrollView
            style={styles.sheetScroll}
            contentContainerStyle={styles.sheetContent}
            showsVerticalScrollIndicator
          >
            <View style={styles.metaBlock}>
              <Text
                maxFontSizeMultiplier={fontScaleLimits.control}
                style={[theme.typography.statusEyebrow, { color: theme.colors.textSecondary }]}
              >
                {t('licenses.licenseLabel')}
              </Text>
              <Text
                maxFontSizeMultiplier={fontScaleLimits.body}
                style={[theme.typography.bodyMedium, { color: theme.colors.textPrimary }]}
                testID="license-detail-license"
              >
                {selected.license}
              </Text>
            </View>

            {selected.version ? (
              <View style={styles.metaBlock}>
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.control}
                  style={[theme.typography.statusEyebrow, { color: theme.colors.textSecondary }]}
                >
                  {t('licenses.versionLabel')}
                </Text>
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.body}
                  style={[theme.typography.cardBody, { color: theme.colors.textPrimary }]}
                >
                  {selected.version}
                </Text>
              </View>
            ) : null}

            {selected.author ? (
              <View style={styles.metaBlock}>
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.control}
                  style={[theme.typography.statusEyebrow, { color: theme.colors.textSecondary }]}
                >
                  {t('licenses.authorLabel')}
                </Text>
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.body}
                  style={[theme.typography.cardBody, { color: theme.colors.textPrimary }]}
                >
                  {selected.author}
                </Text>
              </View>
            ) : null}

            {selected.modifications ? (
              <View style={styles.metaBlock}>
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.control}
                  style={[theme.typography.statusEyebrow, { color: theme.colors.textSecondary }]}
                >
                  {t('licenses.modificationsLabel')}
                </Text>
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.body}
                  style={[theme.typography.cardBody, { color: theme.colors.textSecondary }]}
                >
                  {selected.modifications}
                </Text>
              </View>
            ) : null}

            {selected.url ? (
              <View style={styles.metaBlock}>
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.control}
                  style={[theme.typography.statusEyebrow, { color: theme.colors.textSecondary }]}
                >
                  {t('licenses.sourceLabel')}
                </Text>
                <Text
                  selectable
                  maxFontSizeMultiplier={fontScaleLimits.body}
                  style={[theme.typography.caption, { color: theme.colors.textSecondary }]}
                >
                  {selected.url}
                </Text>
                <View style={styles.linkAction}>
                  <Button
                    title={t('licenses.openSourceLink')}
                    onPress={openSelectedUrl}
                    variant="tonal"
                    size="sm"
                    testID="license-detail-open-url-btn"
                  />
                </View>
              </View>
            ) : null}

            <Divider style={styles.sheetDivider} />

            <Text
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={[
                theme.typography.statusEyebrow,
                styles.fullTextHeading,
                { color: theme.colors.textSecondary },
              ]}
            >
              {t('licenses.fullTextLabel')}
            </Text>

            {selected.isSpdxFallback ? (
              <Text
                maxFontSizeMultiplier={fontScaleLimits.body}
                style={[
                  theme.typography.caption,
                  styles.fallbackNote,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {t('licenses.spdxFallbackNotice')}
              </Text>
            ) : null}

            <Text
              selectable
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[theme.typography.cardBody, { color: theme.colors.textPrimary }]}
              testID="license-detail-text"
            >
              {selected.fullText}
            </Text>
          </ScrollView>
        ) : null}
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  listContent: {
    flexGrow: 1,
  },
  introCard: {
    marginBottom: 8,
  },
  sectionHeader: {
    paddingTop: 16,
    paddingBottom: 8,
  },
  sectionNote: {
    marginTop: 4,
    lineHeight: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 10,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  rowSubtitle: {
    marginTop: 2,
  },
  rowTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  sheetScroll: {
    maxHeight: 440,
  },
  sheetContent: {
    paddingBottom: 16,
  },
  metaBlock: {
    marginBottom: 10,
  },
  linkAction: {
    marginTop: 8,
    alignSelf: 'flex-start',
  },
  sheetDivider: {
    marginVertical: 10,
  },
  fullTextHeading: {
    marginBottom: 6,
  },
  fallbackNote: {
    marginBottom: 8,
  },
});
