import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Dimensions,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
  Platform,
} from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  useAnimatedStyle,
  withSpring,
  useSharedValue,
} from 'react-native-reanimated';

const STORAGE_URL = 'http://127.0.0.1:8003/api/data';
const VISUAL_WS_URL = 'ws://127.0.0.1:8005/ws';

const screenWidth = Dimensions.get('window').width;

type HealthData = {
  ts?: number;
  heart_rate?: number;
}

type WebSocketMessage = {
  '1': number;
  '2': number;
}

export default function Dashboard() {
  // State management
  const [refreshing, setRefreshing] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [history, setHistory] = useState([] as HealthData[]);
  const [errorHistory, setErrorHistory] = useState('');
  const [fVal, setFVal] = useState(0);
  const [aVal, setAVal] = useState(0);
  const [wsError, setWsError] = useState('');

  // Animation values
  const circleScale = useSharedValue(1);
  const opacity = useSharedValue(1);

  // Animated styles
  const animatedCircleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: circleScale.value }],
    opacity: opacity.value,
  }));

  // Fetch historical data
  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    setErrorHistory('');
    try {
      const resp = await fetch(STORAGE_URL);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      setHistory(Array.isArray(data) ? data : []);
    } catch (error) {
      const err = error as Error;
      setErrorHistory(`Connection error: ${err.message}`);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  // Pull to refresh
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchHistory();
    setRefreshing(false);
  }, [fetchHistory]);

  // WebSocket connection
  useEffect(() => {
    let ws: WebSocket | null = null;
    const reconnectDelay = 5000; // 5 seconds

    const connectWebSocket = () => {
      try {
        ws = new WebSocket(VISUAL_WS_URL);
        
        ws.onopen = () => {
          setWsError('');
          console.log('WebSocket Connected');
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data) as WebSocketMessage;
            const newFVal = data['1'] ?? 0;
            const newAVal = data['2'] ?? 0;
            
            setFVal(newFVal);
            setAVal(newAVal);

            // Animate circle on data update
            circleScale.value = withSpring(1.2, {}, () => {
              circleScale.value = withSpring(1);
            });
          } catch (error) {
            console.error('WebSocket message error:', error);
          }
        };

        ws.onerror = () => {
          setWsError('Connection error');
        };

        ws.onclose = () => {
          console.log('WebSocket disconnected. Retrying...');
          setTimeout(connectWebSocket, reconnectDelay);
        };
      } catch (error) {
        const err = error as Error;
        setWsError(`Connection failed: ${err.message}`);
        setTimeout(connectWebSocket, reconnectDelay);
      }
    };

    connectWebSocket();
    return () => ws?.close();
  }, []);

  // Chart data
  const chartData = {
    labels: history.map((d: HealthData, i: number) => String(d.ts || i)),
    datasets: [{
      data: history.length > 0 
        ? history.map((d: HealthData) => d.heart_rate || 0)
        : [0],
      color: (opacity = 1) => `rgba(54, 102, 204, ${opacity})`,
      strokeWidth: 2,
    }],
  };

  return (
    <ScrollView 
      style={styles.bg}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          colors={['#36C']}
        />
      }
    >
      <Text style={styles.title}>🩺 Health Dashboard</Text>

      {/* Historical Metrics Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>📈 Historical Data</Text>
        <TouchableOpacity
          style={styles.button}
          onPress={fetchHistory}
          disabled={loadingHistory}
        >
          <Text style={styles.buttonText}>
            {loadingHistory ? 'Loading...' : 'Load History'}
          </Text>
        </TouchableOpacity>

        {loadingHistory && (
          <ActivityIndicator size="large" color="#36C" style={styles.loader} />
        )}

        {errorHistory ? (
          <View style={styles.errorContainer}>
            <Text style={styles.error}>{errorHistory}</Text>
          </View>
        ) : history.length > 0 ? (
          <LineChart
            data={chartData}
            width={screenWidth - 48}
            height={220}
            chartConfig={{
              ...chartConfig,
              formatYLabel: (value) => Math.round(Number(value)).toString(),
            }}
            bezier
            style={styles.chart}
            withDots={true}
            withShadow={false}
            transparent={true}
          />
        ) : null}
      </View>

      {/* Real-Time Indicator Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>⚡ Live Monitor</Text>
        {wsError ? (
          <View style={styles.errorContainer}>
            <Text style={styles.error}>{wsError}</Text>
          </View>
        ) : (
          <Animated.View style={[styles.circleContainer, animatedCircleStyle]}>
            <Svg height="180" width="180">
              <Circle
                cx="90"
                cy="90"
                r={60 + 40 * fVal}
                fill={aVal === 1 ? '#2ecc40' : '#ff4136'}
                opacity={0.6}
              />
            </Svg>
            <View style={styles.circleTextContainer}>
              <Text style={styles.circleValue}>
                {fVal.toFixed(3)}
              </Text>
              <Text style={[
                styles.circleStatus,
                { color: aVal === 1 ? '#2ecc40' : '#ff4136' }
              ]}>
                {aVal === 1 ? 'Normal' : 'Alert'}
              </Text>
            </View>
          </Animated.View>
        )}
      </View>
    </ScrollView>
  );
}

const chartConfig = {
  backgroundGradientFrom: '#ffffff',
  backgroundGradientTo: '#ffffff',
  color: (opacity = 1) => `rgba(54, 102, 204, ${opacity})`,
  labelColor: (opacity = 1) => `rgba(45, 62, 80, ${opacity})`,
  strokeWidth: 2,
  propsForDots: {
    r: '4',
    strokeWidth: '2',
    stroke: '#36C',
  },
  propsForBackgroundLines: {
    strokeDasharray: '',
    stroke: '#E3E9ED',
  },
};

const styles = StyleSheet.create({
  bg: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  container: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#2d3e50',
    marginBottom: 24,
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    marginBottom: 24,
    width: '100%',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#2d3e50',
    marginBottom: 16,
  },
  button: {
    backgroundColor: '#36C',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginBottom: 16,
  },
  buttonText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  error: {
    color: '#ff4d4f',
    fontWeight: '500',
  },
  errorContainer: {
    backgroundColor: '#fff1f0',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ffccc7',
  },
  loader: {
    marginVertical: 20,
  },
  chart: {
    marginVertical: 8,
    borderRadius: 16,
  },
  circleContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 12,
  },
  circleTextContainer: {
    position: 'absolute',
    alignItems: 'center',
  },
  circleValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2d3e50',
  },
  circleStatus: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 4,
  },
});