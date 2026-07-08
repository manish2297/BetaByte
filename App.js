import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  StyleSheet, Text, View, ScrollView, TouchableOpacity, 
  StatusBar, Animated, Easing, ActivityIndicator, 
  Linking, RefreshControl, TextInput
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

const DEFAULT_KEYWORDS = ['aluminium', 'android 17', 'beta', 'snapdragon', 'leak'];

const PRESET_SOURCES = [
  { id: '1', name: 'Android Authority', url: 'https://www.androidauthority.com/feed/', enabled: true },
  { id: '2', name: 'MacRumors', url: 'https://www.macrumors.com/macrumors.xml', enabled: false },
  { id: '3', name: '9to5Google', url: 'https://9to5google.com/feed/', enabled: true },
  { id: '4', name: 'TechCrunch', url: 'https://techcrunch.com/feed/', enabled: false },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('radar'); // 'radar', 'filters', 'config'
  const [leaks, setLeaks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [keywords, setKeywords] = useState(DEFAULT_KEYWORDS);
  const [sources, setSources] = useState(PRESET_SOURCES);
  const [newKeyword, setNewKeyword] = useState('');

  // Animation Values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const toastSlideAnim = useRef(new Animated.Value(100)).current;

  // Load configuration and cached leaks on startup
  useEffect(() => {
    const loadSavedData = async () => {
      try {
        const savedKeywords = await AsyncStorage.getItem('betabyte_keywords');
        if (savedKeywords) setKeywords(JSON.parse(savedKeywords));

        const savedSources = await AsyncStorage.getItem('betabyte_sources');
        if (savedSources) setSources(JSON.parse(savedSources));

        const savedLeaks = await AsyncStorage.getItem('betabyte_cached_leaks');
        if (savedLeaks) {
          setLeaks(JSON.parse(savedLeaks));
          setLoading(false); // Render cache immediately, bypassing initial spinner
        }
      } catch (e) {
        console.error('Error loading config', e);
      }
    };
    loadSavedData();
  }, []);

  // Multi-feed fetching and filtering
  const fetchTechLeaks = useCallback(async () => {
    try {
      const activeSources = sources.filter(s => s.enabled);
      if (activeSources.length === 0) {
        setLeaks([{ id: '0', title: "No signal sources active. Check configuration.", source: "System", time: "--:--", url: null }]);
        setLoading(false);
        return;
      }

      // Fetch all active feeds in parallel
      const fetchPromises = activeSources.map(async (source) => {
        try {
          const response = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(source.url)}`);
          const data = await response.json();
          if (data && data.items) {
            return data.items.map(item => ({
              title: item.title,
              description: item.description || '',
              pubDate: item.pubDate || '',
              link: item.link,
              sourceName: source.name
            }));
          }
        } catch (err) {
          console.error(`Error fetching feed ${source.name}:`, err);
        }
        return [];
      });

      const results = await Promise.all(fetchPromises);
      const allItems = results.flat();

      // Filter based on active target keywords
      const lowerKeywords = keywords.map(kw => kw.toLowerCase());
      const filtered = allItems.filter(item => {
        if (lowerKeywords.length === 0) return true; // Show everything if no keywords specified
        const content = (item.title + " " + item.description).toLowerCase();
        return lowerKeywords.some(keyword => content.includes(keyword));
      });

      // Sort items by pubDate
      filtered.sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));

      const formatted = filtered.map((item, index) => {
        let timeString = '--:--';
        if (item.pubDate) {
          try {
            const date = new Date(item.pubDate);
            const hours = String(date.getHours()).padStart(2, '0');
            const minutes = String(date.getMinutes()).padStart(2, '0');
            timeString = `${hours}:${minutes}`;
          } catch (e) {
            timeString = item.pubDate.split(' ')[1]?.substring(0, 5) || '--:--';
          }
        }
        return {
          id: `${item.sourceName}-${index}-${item.title.substring(0, 10)}`,
          title: item.title,
          source: item.sourceName,
          time: timeString,
          url: item.link
        };
      });

      if (formatted.length === 0) {
        setLeaks([{ id: '0', title: "No new critical leaks detected on the grid today.", source: "System", time: "--:--", url: null }]);
      } else {
        setLeaks(formatted);
        await AsyncStorage.setItem('betabyte_cached_leaks', JSON.stringify(formatted));
      }
    } catch (error) {
      console.error("Error fetching radar data:", error);
    } finally {
      setLoading(false);
    }
  }, [keywords, sources]);

  // Fetch when keywords or sources configuration changes
  useEffect(() => {
    fetchTechLeaks();
  }, [fetchTechLeaks]);

  // Pull-to-refresh
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchTechLeaks();
    setRefreshing(false);
  }, [fetchTechLeaks]);

  // Initial Load Animations
  useEffect(() => {
    if (!loading) {
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }).start();

      Animated.timing(toastSlideAnim, {
        toValue: 0,
        duration: 600,
        delay: 200,
        easing: Easing.out(Easing.exp),
        useNativeDriver: true,
      }).start();
    }
  }, [loading]);

  const updateKeywords = async (newKeywords) => {
    setKeywords(newKeywords);
    await AsyncStorage.setItem('betabyte_keywords', JSON.stringify(newKeywords));
  };

  const updateSources = async (newSources) => {
    setSources(newSources);
    await AsyncStorage.setItem('betabyte_sources', JSON.stringify(newSources));
  };

  const handleAddKeyword = () => {
    const trimmed = newKeyword.trim().toLowerCase();
    if (trimmed && !keywords.includes(trimmed)) {
      updateKeywords([...keywords, trimmed]);
      setNewKeyword('');
    }
  };

  const handleRemoveKeyword = (kwToRemove) => {
    updateKeywords(keywords.filter(kw => kw !== kwToRemove));
  };

  const handleAddPreset = (preset) => {
    const lowerPreset = preset.toLowerCase();
    if (!keywords.includes(lowerPreset)) {
      updateKeywords([...keywords, lowerPreset]);
    }
  };

  const handleToggleSource = (id) => {
    const updated = sources.map(s => {
      if (s.id === id) {
        return { ...s, enabled: !s.enabled };
      }
      return s;
    });
    updateSources(updated);
  };

  // Neon text highlighting logic
  const renderHighlightedTitle = (title) => {
    if (!title) return null;
    
    const sortedKeywords = [...keywords]
      .filter(k => k.trim().length > 0)
      .sort((a, b) => b.length - a.length);
      
    if (sortedKeywords.length === 0) {
      return <Text style={styles.articleTitle}>{title}</Text>;
    }
    
    const escapedKws = sortedKeywords.map(k => k.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&'));
    const regex = new RegExp(`(${escapedKws.join('|')})`, 'gi');
    const parts = title.split(regex);
    
    return (
      <Text style={styles.articleTitle}>
        {parts.map((part, index) => {
          const isMatch = sortedKeywords.some(
            kw => kw.toLowerCase() === part.toLowerCase()
          );
          return isMatch ? (
            <Text key={index} style={styles.highlightText}>
              {part}
            </Text>
          ) : (
            <Text key={index}>{part}</Text>
          );
        })}
      </Text>
    );
  };

  const renderFiltersTab = () => {
    const presets = ['Apple', 'Intel', 'AMD', 'Qualcomm', 'AI', 'OLED', 'GPU', 'Foldable', 'Pixel', 'Samsung'];
    return (
      <ScrollView contentContainerStyle={styles.tabContainer} showsVerticalScrollIndicator={false}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Radar Filters</Text>
          <Text style={styles.sectionDesc}>
            Specify frequencies (keywords) the scanner monitors. Matching signals appear on the live radar.
          </Text>
        </View>

        <View style={styles.inputRow}>
          <TextInput
            style={styles.keywordInput}
            value={newKeyword}
            onChangeText={setNewKeyword}
            placeholder="Add keyword..."
            placeholderTextColor="#666666"
            onSubmitEditing={handleAddKeyword}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TouchableOpacity style={styles.addButton} onPress={handleAddKeyword} activeOpacity={0.8}>
            <Text style={styles.addButtonText}>+</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.subTitle}>Active Targets ({keywords.length})</Text>
        <View style={styles.tagsContainer}>
          {keywords.map((kw) => (
            <TouchableOpacity 
              key={kw} 
              style={styles.tag} 
              onPress={() => handleRemoveKeyword(kw)}
              activeOpacity={0.7}
            >
              <Text style={styles.tagText}>#{kw}</Text>
              <Text style={styles.tagRemove}>×</Text>
            </TouchableOpacity>
          ))}
          {keywords.length === 0 && (
            <Text style={styles.emptyText}>No active targets. Radar will monitor all feeds.</Text>
          )}
        </View>

        <Text style={styles.subTitle}>Quick Frequency Presets</Text>
        <View style={styles.presetsContainer}>
          {presets.map((preset) => {
            const isActive = keywords.includes(preset.toLowerCase());
            return (
              <TouchableOpacity
                key={preset}
                style={[styles.presetBadge, isActive && styles.presetBadgeActive]}
                onPress={() => isActive ? handleRemoveKeyword(preset.toLowerCase()) : handleAddPreset(preset)}
                activeOpacity={0.7}
              >
                <Text style={[styles.presetBadgeText, isActive && styles.presetBadgeTextActive]}>
                  {preset}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    );
  };

  const renderConfigTab = () => {
    return (
      <ScrollView contentContainerStyle={styles.tabContainer} showsVerticalScrollIndicator={false}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Source Feeds</Text>
          <Text style={styles.sectionDesc}>
            Configure standard feeds providing signal input to the radar board.
          </Text>
        </View>

        <View style={styles.sourcesList}>
          {sources.map((src) => (
            <TouchableOpacity
              key={src.id}
              style={[styles.sourceCard, src.enabled && styles.sourceCardActive]}
              onPress={() => handleToggleSource(src.id)}
              activeOpacity={0.8}
            >
              <View style={styles.sourceCardHeader}>
                <Text style={styles.sourceName}>{src.name}</Text>
                <View style={[styles.statusIndicator, src.enabled ? styles.statusActive : styles.statusInactive]} />
              </View>
              <Text style={styles.sourceUrl} numberOfLines={1}>{src.url}</Text>
              <Text style={[styles.statusText, src.enabled ? styles.statusTextActive : styles.statusTextInactive]}>
                {src.enabled ? "SIGNAL ACTIVE" : "SIGNAL MUTED"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    );
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#050505" />
        
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Beta-Byte</Text>
          <Text style={styles.headerSubtitle}>
            {activeTab === 'radar' && 'Live Radar Grid'}
            {activeTab === 'filters' && 'Frequency Scanner'}
            {activeTab === 'config' && 'Signal Matrix'}
          </Text>
        </View>

        {activeTab === 'radar' && (
          loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#39FF14" />
              <Text style={styles.loadingText}>Scanning frequencies...</Text>
            </View>
          ) : (
            <Animated.ScrollView 
              contentContainerStyle={styles.feedContainer} 
              showsVerticalScrollIndicator={false}
              style={{ opacity: fadeAnim }}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor="#39FF14"
                  colors={['#39FF14']}
                  progressBackgroundColor="#121212"
                />
              }
            >
              {leaks.map((item) => (
                <TouchableOpacity 
                  key={item.id} 
                  style={styles.newsCard} 
                  activeOpacity={0.8}
                  onPress={() => item.url && Linking.openURL(item.url)}
                >
                  <View style={styles.cardTopRow}>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{item.source}</Text>
                    </View>
                    <Text style={styles.timeText}>{item.time}</Text>
                  </View>
                  {renderHighlightedTitle(item.title)}
                </TouchableOpacity>
              ))}
              <View style={{ height: 100 }} />
            </Animated.ScrollView>
          )
        )}

        {activeTab === 'filters' && renderFiltersTab()}
        {activeTab === 'config' && renderConfigTab()}

        {/* Floating Cyber Toast Navigation */}
        <Animated.View style={[
          styles.toastMenuContainer, 
          { transform: [{ translateY: toastSlideAnim }] }
        ]}>
          <View style={styles.toastMenu}>
            <TouchableOpacity 
              style={activeTab === 'radar' ? styles.menuButtonActive : styles.menuButton}
              onPress={() => setActiveTab('radar')}
            >
              <Text style={activeTab === 'radar' ? styles.menuIconActive : styles.menuIcon}>⚡</Text>
              <Text style={activeTab === 'radar' ? styles.menuTextActive : styles.menuText}>Radar</Text>
            </TouchableOpacity>
            
            <View style={styles.menuDivider} />
            
            <TouchableOpacity 
              style={activeTab === 'filters' ? styles.menuButtonActive : styles.menuButton}
              onPress={() => setActiveTab('filters')}
            >
              <Text style={activeTab === 'filters' ? styles.menuIconActive : styles.menuIcon}>🎯</Text>
              <Text style={activeTab === 'filters' ? styles.menuTextActive : styles.menuText}>Filters</Text>
            </TouchableOpacity>
            
            <View style={styles.menuDivider} />
            
            <TouchableOpacity 
              style={activeTab === 'config' ? styles.menuButtonActive : styles.menuButton}
              onPress={() => setActiveTab('config')}
            >
              <Text style={activeTab === 'config' ? styles.menuIconActive : styles.menuIcon}>⚙️</Text>
              <Text style={activeTab === 'config' ? styles.menuTextActive : styles.menuText}>Config</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>

      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#050505' },
  header: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 10 },
  headerTitle: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  headerSubtitle: { color: '#39FF14', fontSize: 13, fontWeight: '700', marginTop: 4, textTransform: 'uppercase', letterSpacing: 1.5, textShadowColor: 'rgba(57, 255, 20, 0.3)', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 4 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: '#666666', marginTop: 12, fontSize: 14, fontWeight: '500' },
  feedContainer: { paddingHorizontal: 16, paddingTop: 10, gap: 12 },
  newsCard: { backgroundColor: '#121212', borderRadius: 16, padding: 18, borderWidth: 1, borderColor: '#222222' },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  badge: { backgroundColor: '#2A2A2A', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  badgeText: { color: '#E0E0E0', fontSize: 12, fontWeight: '600' },
  timeText: { color: '#666666', fontSize: 12, fontWeight: '500' },
  articleTitle: { color: '#F5F5F5', fontSize: 16, fontWeight: '500', lineHeight: 22 },
  toastMenuContainer: { position: 'absolute', bottom: 30, left: 0, right: 0, alignItems: 'center' },
  toastMenu: { flexDirection: 'row', backgroundColor: 'rgba(25, 25, 25, 0.95)', borderRadius: 30, paddingVertical: 8, paddingHorizontal: 20, alignItems: 'center', borderWidth: 1, borderColor: '#333333', shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.5, shadowRadius: 15, elevation: 10 },
  menuButton: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  menuButtonActive: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#333333', borderRadius: 20 },
  menuIcon: { fontSize: 16, marginRight: 6, opacity: 0.6 },
  menuIconActive: { fontSize: 16, marginRight: 6 },
  menuText: { color: '#888888', fontSize: 14, fontWeight: '600' },
  menuTextActive: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  menuDivider: { width: 1, height: 20, backgroundColor: '#444444', marginHorizontal: 4 },

  highlightText: {
    color: '#39FF14',
    fontWeight: '700',
    textShadowColor: 'rgba(57, 255, 20, 0.4)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 4,
  },

  tabContainer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 120,
  },
  sectionHeader: {
    marginBottom: 20,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },
  sectionDesc: {
    color: '#888888',
    fontSize: 14,
    marginTop: 6,
    lineHeight: 20,
  },
  subTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    marginTop: 24,
    marginBottom: 12,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },

  inputRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  keywordInput: {
    flex: 1,
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: '#222222',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: '#FFFFFF',
    fontSize: 15,
  },
  addButton: {
    backgroundColor: '#39FF14',
    width: 50,
    height: 50,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#39FF14',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  addButtonText: {
    color: '#000000',
    fontSize: 24,
    fontWeight: '600',
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(57, 255, 20, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(57, 255, 20, 0.25)',
    borderRadius: 8,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 6,
  },
  tagText: {
    color: '#39FF14',
    fontSize: 14,
    fontWeight: '500',
  },
  tagRemove: {
    color: '#39FF14',
    fontSize: 18,
    fontWeight: '600',
    marginLeft: 8,
  },
  emptyText: {
    color: '#555555',
    fontSize: 14,
    fontStyle: 'italic',
    marginTop: 8,
  },
  presetsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetBadge: {
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: '#222222',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  presetBadgeActive: {
    borderColor: '#39FF14',
    backgroundColor: 'rgba(57, 255, 20, 0.05)',
  },
  presetBadgeText: {
    color: '#888888',
    fontSize: 13,
    fontWeight: '500',
  },
  presetBadgeTextActive: {
    color: '#39FF14',
  },

  sourcesList: {
    gap: 12,
  },
  sourceCard: {
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: '#222222',
    borderRadius: 16,
    padding: 16,
  },
  sourceCardActive: {
    borderColor: '#39FF14',
  },
  sourceCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  sourceName: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  sourceUrl: {
    color: '#555555',
    fontSize: 12,
    marginBottom: 10,
  },
  statusIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusActive: {
    backgroundColor: '#39FF14',
    shadowColor: '#39FF14',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 4,
    elevation: 3,
  },
  statusInactive: {
    backgroundColor: '#FF3B30',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  statusTextActive: {
    color: '#39FF14',
  },
  statusTextInactive: {
    color: '#FF3B30',
  },
});