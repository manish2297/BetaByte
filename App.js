import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  StyleSheet, Text, View, ScrollView, TouchableOpacity, 
  StatusBar, Animated, Easing, ActivityIndicator, 
  Linking, RefreshControl // <-- 1. Import RefreshControl
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

export default function App() {
  const [leaks, setLeaks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false); // <-- 2. Add refreshing state

  // Animation Values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const toastSlideAnim = useRef(new Animated.Value(100)).current;

  // 3. Move the fetch logic into a reusable function
  const fetchTechLeaks = useCallback(async () => {
    try {
      const rssUrl = 'https://www.androidauthority.com/feed/';
      const response = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${rssUrl}`);
      const data = await response.json();

      const targetKeywords = ['aluminium', 'android 17', 'beta', 'snapdragon', 'leak'];
      
      const filteredData = data.items.filter(item => {
        const content = (item.title + " " + item.description).toLowerCase();
        return targetKeywords.some(keyword => content.includes(keyword));
      }).map((item, index) => ({
        id: index.toString(),
        title: item.title,
        source: data.feed.title,
        time: item.pubDate.split(' ')[1].substring(0, 5),
        url: item.link
      }));

      if (filteredData.length === 0) {
        setLeaks([{ id: '0', title: "No new critical leaks detected on the grid today.", source: "System", time: "--:--", url: null }]);
      } else {
        setLeaks(filteredData);
      }
    } catch (error) {
      console.error("Error fetching radar data:", error);
    }
  }, []);

  // 4. Initial Load Trigger
  useEffect(() => {
    const loadInitialData = async () => {
      await fetchTechLeaks();
      setLoading(false);
    };
    loadInitialData();
  }, [fetchTechLeaks]);

  // 5. The Pull-to-Refresh Trigger
  const onRefresh = useCallback(async () => {
    setRefreshing(true); // Shows the spinner
    await fetchTechLeaks(); // Fetches new data
    setRefreshing(false); // Hides the spinner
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

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#050505" />
      
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Beta-Byte</Text>
        <Text style={styles.headerSubtitle}>Live Radar Grid</Text>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#444444" />
          <Text style={styles.loadingText}>Scanning frequencies...</Text>
        </View>
      ) : (
        <Animated.ScrollView 
          contentContainerStyle={styles.feedContainer} 
          showsVerticalScrollIndicator={false}
          style={{ opacity: fadeAnim }}
          // 6. Attach the RefreshControl and style it for Dark Mode
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#FFFFFF" // iOS spinner color
              colors={['#FFFFFF']} // Android spinner color
              progressBackgroundColor="#121212" // Android spinner background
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
              <Text style={styles.articleTitle}>{item.title}</Text>
            </TouchableOpacity>
          ))}
          <View style={{ height: 100 }} />
        </Animated.ScrollView>
      )}

      {/* Animated Floating Toast Menu */}
      <Animated.View style={[
        styles.toastMenuContainer, 
        { transform: [{ translateY: toastSlideAnim }] }
      ]}>
        <View style={styles.toastMenu}>
          <TouchableOpacity style={styles.menuButtonActive}>
            <Text style={styles.menuIconActive}>⚡</Text>
            <Text style={styles.menuTextActive}>Radar</Text>
          </TouchableOpacity>
          <View style={styles.menuDivider} />
          <TouchableOpacity style={styles.menuButton}>
            <Text style={styles.menuIcon}>🎯</Text>
            <Text style={styles.menuText}>Filters</Text>
          </TouchableOpacity>
          <View style={styles.menuDivider} />
          <TouchableOpacity style={styles.menuButton}>
            <Text style={styles.menuIcon}>⚙️</Text>
            <Text style={styles.menuText}>Config</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </SafeAreaView>
    </SafeAreaProvider>
  );
}

// Styling remains exactly the same
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#050505' },
  header: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 10 },
  headerTitle: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  headerSubtitle: { color: '#888888', fontSize: 14, fontWeight: '500', marginTop: 4, textTransform: 'uppercase', letterSpacing: 1 },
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
  menuDivider: { width: 1, height: 20, backgroundColor: '#444444', marginHorizontal: 4 }
});