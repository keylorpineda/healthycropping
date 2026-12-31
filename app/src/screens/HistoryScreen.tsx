import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBar, Card, Chip, CropGlyph, EmptyState, Icon, StatusDot, Toast } from '@/components/ui';
import {
  farmsRepository,
  type DiagnosisSeverity,
  type Farm,
  type Scan,
  scansRepository,
} from '@/db';
import { fontScaleLimits, fontWeights, layoutSpacing, useTheme, withFontFamily } from '@/theme';
import { type SupportedCrop } from '@/version';

import { MainTabBar, type MainTabKey } from './MainTabBar';

export interface HistoryScreenProps {
  onBack?: () => void;
  onOpenScanDetail?: (scanId: string) => void;
  onScanNew?: (crop: SupportedCrop) => void;
  /** Bottom tab bar selection handler. */
  onSelectTab?: (tab: MainTabKey) => void;
  testID?: string;
}

const THUMB_SIZE = 60;

function formatScanDate(isoString: string, language: string): string {
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) {
      return isoString;
    }
    return d.toLocaleDateString(language === 'en' ? 'en-US' : 'es-CR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
}

interface HistoryScanRowProps {
  item: Scan;
  index: number;
  language: string;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}

function HistoryScanRow({
  item,
  index,
  language,
  onOpen,
  onDelete,
}: HistoryScanRowProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const [photoFailed, setPhotoFailed] = useState(false);

  const diseaseKey = `diseases.${item.crop}.${item.predicted_class}`;
  const translatedName = t(diseaseKey);
  const displayTitle = translatedName !== diseaseKey ? translatedName : item.predicted_class;
  const cropLabel = t(`crops.${item.crop}`);
  const formattedDate = formatScanDate(item.scanned_at, language);

  const statusLabel =
    item.severity === 'healthy'
      ? t('status.healthy')
      : item.severity === 'actNow'
        ? t('status.actNow')
        : t('status.watch');

  const urgencyColor =
    item.severity === 'healthy'
      ? theme.colors.status.healthy.main
      : item.severity === 'actNow'
        ? theme.colors.status.act.main
        : theme.colors.status.watch.main;

  const confidencePct = Math.round(item.confidence * 100);
  const hasPhoto = Boolean(item.local_photo_uri?.trim()) && !photoFailed;

  return (
    <View
      style={[
        styles.rowContainer,
        index > 0
          ? {
              borderTopWidth: layoutSpacing.hairlineWidth,
              borderTopColor: theme.colors.hairline,
            }
          : null,
      ]}
      testID={`scan-item-card-${item.id}`}
    >
      {/* Open and delete are siblings: nested pressables break TalkBack focus. */}
      <Pressable
        onPress={() => onOpen(item.id)}
        style={styles.rowPressable}
        android_ripple={{ color: theme.colors.hairline }}
        accessibilityRole="button"
        accessibilityLabel={t('history.scanLabel', {
          disease: displayTitle,
          crop: cropLabel,
          status: statusLabel,
          confidence: confidencePct,
          date: formattedDate,
        })}
        testID={`scan-item-${item.id}`}
      >
        <View
          style={[
            styles.thumbnailContainer,
            {
              borderRadius: theme.radii.button,
              backgroundColor: theme.colors.tonal,
            },
          ]}
        >
          {hasPhoto ? (
            <Image
              source={{ uri: item.local_photo_uri }}
              style={styles.thumbnail}
              contentFit="cover"
              onError={() => setPhotoFailed(true)}
              accessible={false}
              testID={`history-scan-thumb-${item.id}`}
            />
          ) : (
            <View
              style={styles.thumbPlaceholder}
              accessible={false}
              importantForAccessibility="no-hide-descendants"
              testID={`history-scan-placeholder-${item.id}`}
            >
              <CropGlyph crop={item.crop} size={24} />
            </View>
          )}
        </View>

        <View style={styles.rowDetails}>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={fontScaleLimits.body}
            style={[theme.typography.itemTitle, { color: theme.colors.textPrimary }]}
          >
            {displayTitle}
          </Text>

          <View style={styles.rowMeta}>
            <StatusDot tone={item.severity} size="sm" testID={`history-scan-dot-${item.id}`} />
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={[theme.typography.chipLabel, { color: urgencyColor }]}
              testID={`history-scan-status-${item.id}`}
            >
              {statusLabel}
            </Text>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={[
                theme.typography.chipLabel,
                withFontFamily('body', fontWeights.regular),
                styles.metaTail,
                { color: theme.colors.textSecondary },
              ]}
            >
              {`· ${cropLabel}`}
            </Text>
          </View>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[
              theme.typography.chipLabel,
              withFontFamily('body', fontWeights.regular),
              styles.rowDate,
              { color: theme.colors.textSecondary },
            ]}
            testID={`history-scan-date-${item.id}`}
          >
            {formattedDate}
          </Text>
        </View>

        <View style={styles.rowTrailing}>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[
              theme.typography.compactAction,
              withFontFamily('body', fontWeights.bold),
              styles.tabularPct,
              { color: urgencyColor },
            ]}
            testID={`history-scan-pct-${item.id}`}
          >
            {`${confidencePct}%`}
          </Text>
          <Icon
            name="chevron-right"
            size={18}
            color={theme.colors.textTertiary}
            testID={`history-scan-chevron-${item.id}`}
          />
        </View>
      </Pressable>

      <Pressable
        onPress={() => onDelete(item.id)}
        style={styles.deleteButton}
        accessibilityRole="button"
        accessibilityLabel={`${t('common.delete')} ${displayTitle}`}
        testID={`delete-scan-btn-${item.id}`}
      >
        <Icon name="trash-can-outline" size={20} color={theme.colors.textTertiary} />
      </Pressable>
    </View>
  );
}

export function HistoryScreen({
  onBack,
  onOpenScanDetail,
  onScanNew,
  onSelectTab,
  testID = 'history-screen',
}: HistoryScreenProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const theme = useTheme();

  const [scans, setScans] = useState<Scan[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Filters
  const [selectedCrop, setSelectedCrop] = useState<SupportedCrop | 'all'>('all');
  const [selectedSeverity, setSelectedSeverity] = useState<DiagnosisSeverity | 'all'>('all');
  const [selectedFarmId, setSelectedFarmId] = useState<string | 'all'>('all');

  // Undo Toast state
  const [deletedScanId, setDeletedScanId] = useState<string | null>(null);
  const [toastVisible, setToastVisible] = useState<boolean>(false);

  const loadData = useCallback(() => {
    const filters: {
      crop?: SupportedCrop;
      severity?: DiagnosisSeverity;
      farm_id?: string;
    } = {};

    if (selectedCrop !== 'all') filters.crop = selectedCrop;
    if (selectedSeverity !== 'all') filters.severity = selectedSeverity;
    if (selectedFarmId !== 'all') filters.farm_id = selectedFarmId;

    const loadedScans = scansRepository.getAll(filters);
    const loadedFarms = farmsRepository.getAll();

    setScans(loadedScans);
    setFarms(loadedFarms);
  }, [selectedCrop, selectedSeverity, selectedFarmId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRefresh = async () => {
    setRefreshing(true);
    loadData();
    setRefreshing(false);
  };

  const handleDeleteScan = useCallback(
    (id: string) => {
      scansRepository.delete(id);
      setDeletedScanId(id);
      setToastVisible(true);
      loadData();
    },
    [loadData],
  );

  const handleUndoDelete = () => {
    if (deletedScanId) {
      scansRepository.restore(deletedScanId);
      setDeletedScanId(null);
      setToastVisible(false);
      loadData();
    }
  };

  const handleOpenScan = useCallback(
    (id: string) => {
      onOpenScanDetail?.(id);
    },
    [onOpenScanDetail],
  );

  const renderScanItem = ({ item, index }: { item: Scan; index: number }) => (
    <HistoryScanRow
      item={item}
      index={index}
      language={i18n.language}
      onOpen={handleOpenScan}
      onDelete={handleDeleteScan}
    />
  );

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      testID={testID}
    >
      {/* Undo Toast */}
      <Toast
        visible={toastVisible}
        message={t('history.deletedToast')}
        variant="info"
        durationMs={4000}
        action={{
          label: t('history.undo'),
          onPress: handleUndoDelete,
        }}
        onDismiss={() => setToastVisible(false)}
        testID="history-undo-toast"
      />

      {/* Screen Header */}
      <AppBar
        title={t('history.title')}
        titleTestID="history-title"
        onBack={onBack}
        backTestID="history-back-btn"
        actions={
          <Text
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[
              theme.typography.chipLabel,
              styles.countLabel,
              { color: theme.colors.textSecondary, marginRight: theme.spacing.sm },
            ]}
            testID="history-count-badge"
          >
            {t('history.records', { count: scans.length })}
          </Text>
        }
      />

      {/* Filter Section */}
      <View style={styles.filterSection}>
        {/* Crop Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
          contentContainerStyle={[
            styles.filterRow,
            { paddingHorizontal: layoutSpacing.screenHorizontal },
          ]}
        >
          <Chip
            label={t('history.filterAll')}
            tone="inverse"
            selected={selectedCrop === 'all'}
            onPress={() => setSelectedCrop('all')}
            testID="filter-crop-all"
          />
          <View style={styles.chipGap} />
          <Chip
            label={t('crops.coffee')}
            tone="inverse"
            selected={selectedCrop === 'coffee'}
            onPress={() => setSelectedCrop('coffee')}
            testID="filter-crop-coffee"
          />
          <View style={styles.chipGap} />
          <Chip
            label={t('crops.cacao')}
            tone="inverse"
            selected={selectedCrop === 'cacao'}
            onPress={() => setSelectedCrop('cacao')}
            testID="filter-crop-cacao"
          />
          <View style={styles.chipGap} />
          <Chip
            label={t('crops.banana')}
            tone="inverse"
            selected={selectedCrop === 'banana'}
            onPress={() => setSelectedCrop('banana')}
            testID="filter-crop-banana"
          />
        </ScrollView>

        {/* Severity Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={[styles.filterScroll, styles.filterRowOffset]}
          contentContainerStyle={[
            styles.filterRow,
            { paddingHorizontal: layoutSpacing.screenHorizontal },
          ]}
        >
          <Chip
            label={t('history.filterAll')}
            tone="inverse"
            selected={selectedSeverity === 'all'}
            onPress={() => setSelectedSeverity('all')}
            testID="filter-severity-all"
          />
          <View style={styles.chipGap} />
          <Chip
            label={t('status.healthy')}
            tone="inverse"
            selected={selectedSeverity === 'healthy'}
            onPress={() => setSelectedSeverity('healthy')}
            testID="filter-severity-healthy"
          />
          <View style={styles.chipGap} />
          <Chip
            label={t('status.watch')}
            tone="inverse"
            selected={selectedSeverity === 'watch'}
            onPress={() => setSelectedSeverity('watch')}
            testID="filter-severity-watch"
          />
          <View style={styles.chipGap} />
          <Chip
            label={t('status.actNow')}
            tone="inverse"
            selected={selectedSeverity === 'actNow'}
            onPress={() => setSelectedSeverity('actNow')}
            testID="filter-severity-actNow"
          />
        </ScrollView>

        {/* Farm Filter Chips if farms exist */}
        {farms.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={[styles.filterScroll, styles.filterRowOffset]}
            contentContainerStyle={[
              styles.filterRow,
              { paddingHorizontal: layoutSpacing.screenHorizontal },
            ]}
          >
            <Chip
              label={t('history.allFarms')}
              tone="inverse"
              selected={selectedFarmId === 'all'}
              onPress={() => setSelectedFarmId('all')}
              testID="filter-farm-all"
            />
            {farms.map((f) => (
              <React.Fragment key={f.id}>
                <View style={styles.chipGap} />
                <Chip
                  label={f.name}
                  tone="inverse"
                  selected={selectedFarmId === f.id}
                  onPress={() => setSelectedFarmId(f.id)}
                  testID={`filter-farm-${f.id}`}
                />
              </React.Fragment>
            ))}
          </ScrollView>
        )}
      </View>

      {/* Scans List / Empty State */}
      <FlatList
        data={scans}
        keyExtractor={(item) => item.id}
        renderItem={renderScanItem}
        contentContainerStyle={[
          styles.listContent,
          { paddingHorizontal: layoutSpacing.screenHorizontal },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[theme.colors.primary]}
          />
        }
        ListEmptyComponent={
          <Card variant="tonal" style={styles.emptyContainer}>
            <EmptyState
              title={t('history.noScansTitle')}
              description={t('history.noScansDescription')}
              actionLabel={t('home.scanAction')}
              onAction={() => onScanNew?.(selectedCrop !== 'all' ? selectedCrop : 'coffee')}
              testID="history-empty-state"
            />
          </Card>
        }
      />

      <MainTabBar activeTab="history" onSelectTab={onSelectTab} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  countLabel: {
    fontVariant: ['tabular-nums'],
  },
  filterSection: {
    paddingBottom: 12,
  },
  filterScroll: {
    flexGrow: 0,
  },
  filterRowOffset: {
    marginTop: 8,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chipGap: {
    width: 8,
  },
  listContent: {
    paddingBottom: 24,
  },
  rowContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowPressable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    paddingVertical: 12,
    gap: 12,
  },
  thumbnailContainer: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    overflow: 'hidden',
    flexShrink: 0,
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  thumbPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowDetails: {
    flex: 1,
    minWidth: 0,
  },
  rowMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  rowDate: {
    marginTop: 2,
  },
  metaTail: {
    flex: 1,
    minWidth: 0,
  },
  rowTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tabularPct: {
    fontVariant: ['tabular-nums'],
  },
  deleteButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  emptyContainer: {
    marginTop: 20,
    alignItems: 'center',
  },
});
