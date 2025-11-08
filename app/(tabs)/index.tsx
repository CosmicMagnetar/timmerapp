import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  TextInput,
  StyleSheet,
  ScrollView,
  Animated,
  Dimensions,
  Switch,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Circle } from 'react-native-svg';
import * as Speech from 'expo-speech';
import * as Notifications from 'expo-notifications';
import { Wind, Plus, Play, Pause, RotateCcw, Trash2, Moon, Sun, Bell, BellOff } from 'lucide-react-native';

const { width } = Dimensions.get('window');

// Configure notification handler
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

interface Timer {
  name: string;
  inhale: number;
  hold: number;
  exhale: number;
}

const DEFAULT_TIMERS: Timer[] = [
  { name: "4-7-8 Relaxing", inhale: 4, hold: 7, exhale: 8 },
  { name: "Box Breathing", inhale: 4, hold: 4, exhale: 4 },
  { name: "4-4-6 Calming", inhale: 4, hold: 4, exhale: 6 },
];

export default function App() {
  const [timers, setTimers] = useState<Timer[]>(DEFAULT_TIMERS);
  const [currentTimer, setCurrentTimer] = useState<Timer>(DEFAULT_TIMERS[0]);
  const [stage, setStage] = useState<"Inhale" | "Hold" | "Exhale">("Inhale");
  const [count, setCount] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [customTimer, setCustomTimer] = useState({ name: "", inhale: "", hold: "", exhale: "" });
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);

  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const prevStageRef = useRef<string>(stage);

  // Load settings on mount
  useEffect(() => {
    loadSettings();
    requestNotificationPermissions();
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      Speech.stop();
      Notifications.cancelAllScheduledNotificationsAsync();
    };
  }, []);

  // Timer cycle effect
  useEffect(() => {
    if (isRunning) startTimerCycle();
    else if (intervalRef.current) clearInterval(intervalRef.current);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [isRunning, stage, currentTimer]);

  // Animate circle scaling per stage
  useEffect(() => {
    if (stage === "Inhale") animateScale(1.15, 1000);
    else if (stage === "Exhale") animateScale(0.85, 1000);
    else animateScale(1, 500);

    // Speak stage or count
    if (voiceEnabled && isRunning) {
      if (count === 0 && prevStageRef.current !== stage) {
        speak(stage);
        prevStageRef.current = stage;
      } else if (count > 0) speak(count.toString());
    }
  }, [count, stage]);

  const animateScale = (toValue: number, duration: number) => {
    Animated.timing(scaleAnim, { toValue, duration, useNativeDriver: true }).start();
  };

  const speak = (text: string) => {
    Speech.speak(text, { language: 'en-US', pitch: 1.0, rate: 0.9 });
  };

  const requestNotificationPermissions = async () => {
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted') {
      console.log('Notification permissions not granted');
    }
  };

  const sendNotification = async (title: string, body: string) => {
    if (!notificationsEnabled) return;
    
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: false,
      },
      trigger: null, // Send immediately
    });
  };

  const loadSettings = async () => {
    try {
      const [savedTimers, savedDarkMode, savedVoice, savedNotifications] = await Promise.all([
        AsyncStorage.getItem("customTimers"),
        AsyncStorage.getItem("darkMode"),
        AsyncStorage.getItem("voiceEnabled"),
        AsyncStorage.getItem("notificationsEnabled"),
      ]);
      if (savedTimers) {
        const customTimers = JSON.parse(savedTimers);
        setTimers([...DEFAULT_TIMERS, ...customTimers]);
      }
      if (savedDarkMode !== null) setIsDarkMode(JSON.parse(savedDarkMode));
      if (savedVoice !== null) setVoiceEnabled(JSON.parse(savedVoice));
      if (savedNotifications !== null) setNotificationsEnabled(JSON.parse(savedNotifications));
    } catch (error) { console.error(error); }
  };

  const saveSettings = async () => {
    try {
      await Promise.all([
        AsyncStorage.setItem("darkMode", JSON.stringify(isDarkMode)),
        AsyncStorage.setItem("voiceEnabled", JSON.stringify(voiceEnabled)),
        AsyncStorage.setItem("notificationsEnabled", JSON.stringify(notificationsEnabled)),
      ]);
    } catch (error) { console.error(error); }
  };

  useEffect(() => { saveSettings(); }, [isDarkMode, voiceEnabled, notificationsEnabled]);

  const saveCustomTimers = async (customTimers: Timer[]) => {
    try { await AsyncStorage.setItem("customTimers", JSON.stringify(customTimers)); }
    catch (error) { console.error(error); }
  };

  const startTimerCycle = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setCount(0);
    let counter = 0;
    const duration = stage === "Inhale" ? currentTimer.inhale :
                     stage === "Hold" ? currentTimer.hold : currentTimer.exhale;
    
    // Send notification when stage starts
    const stageInstruction = stage === "Inhale" ? "Breathe in slowly" : 
                             stage === "Hold" ? "Hold gently" : "Breathe out slowly";
    sendNotification(`${stage} - ${duration}s`, stageInstruction);
    
    intervalRef.current = setInterval(() => {
      counter++;
      setCount(counter);
      if (counter >= duration) {
        setStage(prev => prev === "Inhale" ? "Hold" : prev === "Hold" ? "Exhale" : "Inhale");
      }
    }, 1000);
  };

  const toggleTimer = () => setIsRunning(!isRunning);
  const resetTimer = () => {
    setIsRunning(false);
    setStage("Inhale");
    setCount(0);
    prevStageRef.current = "Inhale";
    Speech.stop();
    Notifications.cancelAllScheduledNotificationsAsync();
    if (intervalRef.current) clearInterval(intervalRef.current);
  };

  const addCustomTimer = () => {
    if (!customTimer.inhale || !customTimer.hold || !customTimer.exhale) return;
    const newTimer: Timer = {
      name: customTimer.name || `Custom ${timers.length - DEFAULT_TIMERS.length + 1}`,
      inhale: Number(customTimer.inhale),
      hold: Number(customTimer.hold),
      exhale: Number(customTimer.exhale)
    };
    const customTimers = timers.slice(DEFAULT_TIMERS.length);
    const updatedCustomTimers = [...customTimers, newTimer];
    setTimers([...DEFAULT_TIMERS, ...updatedCustomTimers]);
    saveCustomTimers(updatedCustomTimers);
    setModalVisible(false);
    setCustomTimer({ name: "", inhale: "", hold: "", exhale: "" });
  };

  const deleteTimer = (index: number) => {
    if (index < DEFAULT_TIMERS.length) return;
    const customTimers = timers.slice(DEFAULT_TIMERS.length);
    customTimers.splice(index - DEFAULT_TIMERS.length, 1);
    setTimers([...DEFAULT_TIMERS, ...customTimers]);
    saveCustomTimers(customTimers);
    if (currentTimer === timers[index]) { setCurrentTimer(DEFAULT_TIMERS[0]); resetTimer(); }
  };

  const selectTimer = (timer: Timer) => { setCurrentTimer(timer); resetTimer(); };

  const duration = stage === "Inhale" ? currentTimer.inhale :
                   stage === "Hold" ? currentTimer.hold : currentTimer.exhale;
  const progress = count / duration;

  const getStageColor = () => stage === "Inhale" ? "#3B82F6" : stage === "Hold" ? "#A855F7" : "#10B981";
  const getStageInstruction = () => stage === "Inhale" ? "Breathe in slowly" : stage === "Hold" ? "Hold gently" : "Breathe out slowly";

  const circleRadius = 100;
  const circumference = 2 * Math.PI * circleRadius;
  const strokeDashoffset = circumference * (1 - progress);

  const theme = isDarkMode ? darkStyles : lightStyles;

  // Dynamic timer item style helper
  const getTimerItemStyles = (timer: Timer, index: number) => {
    const isActive = currentTimer === timer;
    return {
      backgroundColor: isActive
        ? isDarkMode ? '#2D3748' : '#E0E7FF'
        : isDarkMode ? darkStyles.timerItem.backgroundColor : lightStyles.timerItem.backgroundColor,
      borderColor: isActive
        ? '#6366F1'
        : isDarkMode ? darkStyles.timerItem.borderColor : lightStyles.timerItem.borderColor,
    };
  };

  return (
    <ScrollView style={[styles.container, theme.container]} contentContainerStyle={styles.contentContainer}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <Wind color={isDarkMode ? '#FFFFFF' : '#1F2937'} size={32} />
          <View style={styles.headerTextContainer}>
            <Text style={[styles.title, theme.text]}>Breathing Timer</Text>
            <Text style={[styles.subtitle, theme.textSecondary]}>Find your calm with guided breathing</Text>
          </View>
        </View>
        <View style={styles.settingsRow}>
          <View style={styles.settingItem}>
            {isDarkMode ? <Moon color="#FFFFFF" size={20} /> : <Sun color="#1F2937" size={20} />}
            <Switch
              value={isDarkMode}
              onValueChange={setIsDarkMode}
              trackColor={{ false: '#D1D5DB', true: '#6366F1' }}
              thumbColor={isDarkMode ? '#FFFFFF' : '#F3F4F6'}
            />
          </View>
          <View style={styles.settingItem}>
            <Text style={[styles.settingLabel, theme.text]}>Voice</Text>
            <Switch
              value={voiceEnabled}
              onValueChange={setVoiceEnabled}
              trackColor={{ false: '#D1D5DB', true: '#6366F1' }}
              thumbColor={voiceEnabled ? '#FFFFFF' : '#F3F4F6'}
            />
          </View>
          <View style={styles.settingItem}>
            {notificationsEnabled ? <Bell color={isDarkMode ? '#FFFFFF' : '#1F2937'} size={20} /> : <BellOff color={isDarkMode ? '#FFFFFF' : '#1F2937'} size={20} />}
            <Switch
              value={notificationsEnabled}
              onValueChange={setNotificationsEnabled}
              trackColor={{ false: '#D1D5DB', true: '#6366F1' }}
              thumbColor={notificationsEnabled ? '#FFFFFF' : '#F3F4F6'}
            />
          </View>
        </View>
      </View>

      {/* Timer Card */}
      <View style={[styles.timerCard, theme.card]}>
        <Text style={[styles.timerName, theme.text]}>{currentTimer.name}</Text>
        <Text style={[styles.timerPattern, theme.textSecondary]}>
          {currentTimer.inhale}s • {currentTimer.hold}s • {currentTimer.exhale}s
        </Text>

        <View style={styles.circleContainer}>
          <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
            <Svg width={240} height={240}>
              <Circle
                cx={120}
                cy={120}
                r={circleRadius}
                stroke={isDarkMode ? '#374151' : '#E5E7EB'}
                strokeWidth={12}
                fill="none"
              />
              <Circle
                cx={120}
                cy={120}
                r={circleRadius}
                stroke={getStageColor()}
                strokeWidth={12}
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                rotation="-90"
                origin="120, 120"
              />
            </Svg>
            <View style={styles.circleContent}>
              <Text style={[styles.countText, { color: getStageColor() }]}>{count}</Text>
              <Text style={[styles.stageText, theme.text]}>{stage}</Text>
              <Text style={[styles.durationText, theme.textSecondary]}>of {duration}s</Text>
            </View>
          </Animated.View>
        </View>

        <Text style={[styles.instruction, theme.textSecondary]}>{getStageInstruction()}</Text>

        <View style={styles.controlButtons}>
          <TouchableOpacity
            style={[styles.button, isRunning ? styles.pauseButton : styles.playButton]}
            onPress={toggleTimer}
          >
            {isRunning ? <Pause color="#FFFFFF" size={20} /> : <Play color="#FFFFFF" size={20} />}
            <Text style={styles.buttonText}>{isRunning ? 'Pause' : 'Start'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.button, styles.resetButton, theme.resetButton]} onPress={resetTimer}>
            <RotateCcw color={isDarkMode ? '#FFFFFF' : '#4B5563'} size={20} />
            <Text style={[styles.buttonText, theme.resetButtonText]}>Reset</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Timer Presets */}
      <View style={[styles.presetsCard, theme.card]}>
        <View style={styles.presetsHeader}>
          <Text style={[styles.presetsTitle, theme.text]}>Your Timers</Text>
          <TouchableOpacity style={styles.addButton} onPress={() => setModalVisible(true)}>
            <Plus color="#FFFFFF" size={16} />
            <Text style={styles.addButtonText}>Add Custom</Text>
          </TouchableOpacity>
        </View>

        {timers.map((timer, index) => (
          <TouchableOpacity
            key={index}
            style={[styles.timerItem, getTimerItemStyles(timer, index)]}
            onPress={() => selectTimer(timer)}
          >
            <View style={styles.timerItemContent}>
              <Text style={[styles.timerItemName, theme.text]}>{timer.name}</Text>
              <Text style={[styles.timerItemPattern, theme.textSecondary]}>
                {timer.inhale}-{timer.hold}-{timer.exhale} pattern
              </Text>
            </View>
            {index >= DEFAULT_TIMERS.length && (
              <TouchableOpacity
                style={styles.deleteButton}
                onPress={() => deleteTimer(index)}
              >
                <Trash2 color="#EF4444" size={18} />
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        ))}
      </View>

      {/* Custom Timer Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, theme.card]}>
            <Text style={[styles.modalTitle, theme.text]}>Create Custom Timer</Text>
            <TextInput
              style={[styles.input, theme.input, theme.text]}
              placeholder="Timer Name (optional)"
              placeholderTextColor={isDarkMode ? '#9CA3AF' : '#6B7280'}
              value={customTimer.name}
              onChangeText={(text) => setCustomTimer({ ...customTimer, name: text })}
            />
            <TextInput
              style={[styles.input, theme.input, theme.text]}
              placeholder="Inhale Duration (seconds)"
              placeholderTextColor={isDarkMode ? '#9CA3AF' : '#6B7280'}
              keyboardType="numeric"
              value={customTimer.inhale}
              onChangeText={(text) => setCustomTimer({ ...customTimer, inhale: text })}
            />
            <TextInput
              style={[styles.input, theme.input, theme.text]}
              placeholder="Hold Duration (seconds)"
              placeholderTextColor={isDarkMode ? '#9CA3AF' : '#6B7280'}
              keyboardType="numeric"
              value={customTimer.hold}
              onChangeText={(text) => setCustomTimer({ ...customTimer, hold: text })}
            />
            <TextInput
              style={[styles.input, theme.input, theme.text]}
              placeholder="Exhale Duration (seconds)"
              placeholderTextColor={isDarkMode ? '#9CA3AF' : '#6B7280'}
              keyboardType="numeric"
              value={customTimer.exhale}
              onChangeText={(text) => setCustomTimer({ ...customTimer, exhale: text })}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalButton, styles.modalButtonPrimary]} onPress={addCustomTimer}>
                <Text style={styles.modalButtonText}>Save Timer</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalButtonSecondary, theme.modalButtonSecondary]}
                onPress={() => { setModalVisible(false); setCustomTimer({ name: "", inhale: "", hold: "", exhale: "" }); }}
              >
                <Text style={[styles.modalButtonText, styles.modalButtonTextSecondary, theme.text]}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    padding: 20,
    paddingTop: 60,
  },
  header: {
    marginBottom: 24,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerTextContainer: {
    marginLeft: 12,
    flex: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
  },
  settingsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    gap: 8,
    flexWrap: 'wrap',
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  settingLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  timerCard: {
    borderRadius: 24,
    padding: 24,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  timerName: {
    fontSize: 24,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 4,
  },
  timerPattern: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 24,
  },
  circleContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  circleContent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    fontSize: 64,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  stageText: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 2,
  },
  durationText: {
    fontSize: 14,
  },
  instruction: {
    fontSize: 16,
    textAlign: 'center',
    fontStyle: 'italic',
    marginBottom: 24,
  },
  controlButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  playButton: {
    backgroundColor: '#6366F1',
  },
  pauseButton: {
    backgroundColor: '#EF4444',
  },
  resetButton: {
    backgroundColor: '#E5E7EB',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  presetsCard: {
    borderRadius: 24,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  presetsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  presetsTitle: {
    fontSize: 20,
    fontWeight: '600',
  },
  addButton: {
    backgroundColor: '#6366F1',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  timerItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#E5E7EB',
    marginBottom: 12,
  },
  timerItemContent: {
    flex: 1,
  },
  timerItemName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  timerItemPattern: {
    fontSize: 14,
  },
  deleteButton: {
    padding: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    fontSize: 16,
  },
  modalButtons: {
    gap: 12,
    marginTop: 8,
  },
  modalButton: {
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalButtonPrimary: {
    backgroundColor: '#6366F1',
  },
  modalButtonSecondary: {
    backgroundColor: '#F3F4F6',
  },
  modalButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  modalButtonTextSecondary: {
    color: '#4B5563',
  },
});

const lightStyles = StyleSheet.create({
  container: {
    backgroundColor: '#F9FAFB',
  },
  card: {
    backgroundColor: '#FFFFFF',
  },
  text: {
    color: '#1F2937',
  },
  textSecondary: {
    color: '#6B7280',
  },
  input: {
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
  },
  timerItem: {
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  resetButton: {
    backgroundColor: '#E5E7EB',
  },
  resetButtonText: {
    color: '#4B5563',
  },
  modalButtonSecondary: {
    backgroundColor: '#F3F4F6',
  },
});

const darkStyles = StyleSheet.create({
  container: {
    backgroundColor: '#111827',
  },
  card: {
    backgroundColor: '#1F2937',
  },
  text: {
    color: '#FFFFFF',
  },
  textSecondary: {
    color: '#9CA3AF',
  },
  input: {
    borderColor: '#374151',
    backgroundColor: '#111827',
  },
  timerItem: {
    borderColor: '#374151',
    backgroundColor: '#1F2937',
  },
  resetButton: {
    backgroundColor: '#374151',
  },
  resetButtonText: {
    color: '#FFFFFF',
  },
  modalButtonSecondary: {
    backgroundColor: '#374151',
  },
});