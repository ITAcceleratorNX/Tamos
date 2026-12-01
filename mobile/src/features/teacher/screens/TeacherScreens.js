import React, { useState, useEffect, useRef } from 'react';
import { View, Pressable, ScrollView, Animated, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@shared/theme/ThemeContext';
import { Screen, useBottomChromePadding } from '@shared/components/Screen';
import { Txt, Ink } from '@shared/components/Txt';
import Icon from '@shared/components/Icon';
import { HexBadge } from '@shared/components/Hex';
import { Card, Pill, Avatar, PrimaryButton, AppHeader, ScreenHeader, SectionTitle, CircleButton } from '@shared/components/ui';
import { GradCard, GRAD } from '@shared/components/Grad';
import { useAppState } from '@shared/state/AppState';
import { useAuth } from '@features/auth/AuthContext';
import { TEACHER, AI_QUESTIONS } from '@shared/data/mock';
import { LessonRow, ProfileRow, QuickAction, brandColor } from '@shared/ui/rows';
import { useMyProfile } from '@shared/hooks/useProfile';
import { useMySchedule } from '@shared/hooks/useSchedule';
import { HomeroomSection } from '@features/access';

const chunk = (arr, n) => arr.reduce((rows, item, i) => {
  if (i % n === 0) rows.push([]);
  rows[rows.length - 1].push(item);
  return rows;
}, []);

// ═══ HOME ═══
export function TeacherHome({ nav }) {
  const { c } = useTheme();
  const { fullName } = useAuth();
  const { loading, error, data, emptyMessage } = useMySchedule();
  const lessons = data?.lessons || [];
  const nowLesson = lessons.find((l) => l.status === 'now') || lessons.find((l) => l.status === 'upcoming');
  // Правило то же, что в расписании: карточка урока грузится по id фактического
  // урока, и строка без него никуда не ведёт.
  const openLesson = (lesson) => {
    if (lesson?.lessonInstanceId) nav('lesson', lesson);
  };
  const actions = [
    { icon: 'qr', color: 'green', label: 'Сканировать QR', to: 'scanner' },
    { icon: 'pencil', color: 'blue', label: 'Выставить оценки', to: 'journal' },
    { icon: 'sparkle', color: 'red', label: 'AI-тест', to: 'ai-upload' },
    { icon: 'chat', color: 'gold', label: 'Фидбек', to: 'feedback-write' },
  ];
  return (
    <Screen>
      <AppHeader
        greeting="Добрый день,"
        name={fullName || TEACHER.name}
        right={<CircleButton icon="bell" badge onPress={() => nav('notifications')} />}
      />

      {loading ? (
        <View style={{ padding: 24, alignItems: 'center' }}>
          <ActivityIndicator color={c.blue} />
        </View>
      ) : nowLesson ? (
        <GradCard colors={GRAD.blue} style={{ marginHorizontal: 16, marginBottom: 16 }} padding={18}>
          <Pill style={{ backgroundColor: 'rgba(255,255,255,0.18)', color: '#fff' }}>
            {nowLesson.status === 'now' ? '● Сейчас' : 'Далее'}
          </Pill>
          <Txt style={{ fontSize: 22, fontWeight: '700', marginTop: 10, letterSpacing: -0.4 }}>
            {nowLesson.subject}
            {nowLesson.className ? ` · ${nowLesson.className}` : ''}
          </Txt>
          <Txt style={{ fontSize: 13, opacity: 0.9, marginTop: 4 }}>
            {nowLesson.room} · {nowLesson.time}–{nowLesson.end}
          </Txt>
          <View style={{ marginTop: 14, flexDirection: 'row', alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }} />
            <Pressable onPress={() => openLesson(nowLesson)} style={{ backgroundColor: 'rgba(255,255,255,0.20)', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14 }}>
              <Txt style={{ color: '#fff', fontSize: 13, fontWeight: '600' }}>Урок →</Txt>
            </Pressable>
          </View>
        </GradCard>
      ) : (
        <Card style={{ marginHorizontal: 16, marginBottom: 16, padding: 18 }}>
          <Txt style={{ fontSize: 14, color: c.ink2 }}>{error || emptyMessage || 'Сегодня уроков нет'}</Txt>
        </Card>
      )}

      <View style={{ marginHorizontal: 16, marginBottom: 18, gap: 8 }}>
        {chunk(actions, 2).map((row, ri) => (
          <View key={ri} style={{ flexDirection: 'row', gap: 8 }}>
            {row.map((q, i) => (
              <QuickAction key={i} icon={q.icon} color={q.color} label={q.label} onPress={() => nav(q.to)} />
            ))}
          </View>
        ))}
      </View>

      <SectionTitle title="Расписание сегодня" />
      <View style={{ gap: 8, marginHorizontal: 16, marginBottom: 18 }}>
        {lessons.map((l, i) => (
          <LessonRow
            key={l.lessonId || i}
            lesson={{
              ...l,
              subject: l.className ? `${l.subject} · ${l.className}` : l.subject,
            }}
            onPress={() => openLesson(l)}
          />
        ))}
        {!loading && lessons.length === 0 ? (
          <Txt style={{ color: c.ink3, fontSize: 14 }}>{error || emptyMessage || 'Нет уроков'}</Txt>
        ) : null}
      </View>

      {/* Плитка «Оценки» из макета (Figma `glavnaya-teacher`, 2098:5234): вход в
          журнал и итоги четверти с главной, а не только через вкладку. */}
      <Card
        style={{ marginHorizontal: 16, marginBottom: 18, padding: 16 }}
        onPress={() => nav('journal')}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <HexBadge size={44} fill={c.blue} icon="award" iconColor="#fff" iconSize={20} />
          <View style={{ flex: 1 }}>
            <Txt style={{ fontSize: 15, fontWeight: '700' }}>Оценки</Txt>
            <Txt style={{ fontSize: 12, color: c.ink3, marginTop: 2 }}>
              Журнал и итоги четверти
            </Txt>
          </View>
          <Icon name="chevronRight" size={18} color={c.ink3} />
        </View>
      </Card>

      <SectionTitle title="Нужно сделать" />
      <Card style={{ marginHorizontal: 16, marginBottom: 100, padding: 18 }} onPress={() => nav('feedback-write')}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <HexBadge size={44} fill={c.goldDeep} icon="chat" iconColor="#fff" iconSize={20} />
          <View style={{ flex: 1 }}>
            <Txt style={{ fontSize: 14, fontWeight: '700' }}>Monthly feedback · 4 «Б»</Txt>
            <Txt style={{ fontSize: 12, color: c.ink3, marginTop: 2 }}>До 31 мая · осталось 6 из 24 учеников</Txt>
            <View style={{ marginTop: 8, height: 5, backgroundColor: c.bg2, borderRadius: 999, overflow: 'hidden' }}>
              <View style={{ width: '75%', height: '100%', backgroundColor: c.goldDeep }} />
            </View>
          </View>
          <Icon name="chevronRight" size={18} color={c.ink3} />
        </View>
      </Card>
    </Screen>
  );
}

// ═══ QR SCANNER ═══
export function TeacherScanner({ nav }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const appState = useAppState();
  const [scanned, setScanned] = useState(null);
  const scan = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const t = setTimeout(() => setScanned({ name: 'Айкоркем С.', time: '11:00', subject: 'Чтение' }), 2500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scan, { toValue: 1, duration: 1000, useNativeDriver: true }),
        Animated.timing(scan, { toValue: 0, duration: 1000, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  if (scanned) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Ink color="#fff">
          <HexBadge size={120} fill={c.green} icon="check" iconColor="#fff" iconSize={56} iconStrokeWidth={3} style={{ alignSelf: 'center' }} />
          <Txt style={{ fontSize: 26, fontWeight: '700', marginTop: 24, letterSpacing: -0.5, textAlign: 'center' }}>Отмечено</Txt>
          <Txt style={{ fontSize: 16, opacity: 0.9, marginTop: 8, textAlign: 'center' }}>{scanned.name}</Txt>
          <Txt style={{ fontSize: 13, opacity: 0.7, marginTop: 2, textAlign: 'center' }}>{scanned.subject} · {scanned.time}</Txt>
          <View style={{ marginTop: 28, flexDirection: 'row', gap: 10, justifyContent: 'center' }}>
            <Pressable onPress={() => setScanned(null)} style={{ paddingVertical: 12, paddingHorizontal: 18, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.15)' }}>
              <Txt style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>Ещё ученик</Txt>
            </Pressable>
            <Pressable onPress={() => { appState.toast('Класс отмечен'); nav.back(); }} style={{ paddingVertical: 12, paddingHorizontal: 18, borderRadius: 999, backgroundColor: c.green }}>
              <Txt style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>Готово</Txt>
            </Pressable>
          </View>
        </Ink>
      </View>
    );
  }

  const corners = {
    tl: { top: -3, left: -3, borderTopLeftRadius: 32, borderTopWidth: 4, borderLeftWidth: 4 },
    tr: { top: -3, right: -3, borderTopRightRadius: 32, borderTopWidth: 4, borderRightWidth: 4 },
    bl: { bottom: -3, left: -3, borderBottomLeftRadius: 32, borderBottomWidth: 4, borderLeftWidth: 4 },
    br: { bottom: -3, right: -3, borderBottomRightRadius: 32, borderBottomWidth: 4, borderRightWidth: 4 },
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <View style={{ position: 'absolute', top: insets.top + 16, left: 0, right: 0, paddingHorizontal: 20, zIndex: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => nav.back()} style={{ width: 40, height: 40, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="x" size={20} color="#fff" />
        </Pressable>
        <Txt style={{ fontSize: 16, fontWeight: '700', color: '#fff' }}>Сканировать QR</Txt>
        <View style={{ width: 40 }} />
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 260, height: 260 }}>
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 32, borderWidth: 3, borderColor: '#fff', opacity: 0.35 }} />
          {Object.keys(corners).map((k) => (
            <View key={k} style={[{ position: 'absolute', width: 48, height: 48, borderColor: c.green }, corners[k]]} />
          ))}
          <Animated.View
            style={{
              position: 'absolute',
              left: 8,
              right: 8,
              height: 3,
              backgroundColor: c.green,
              borderRadius: 999,
              transform: [{ translateY: scan.interpolate({ inputRange: [0, 1], outputRange: [0, 257] }) }],
            }}
          />
        </View>
      </View>

      <View style={{ position: 'absolute', bottom: insets.bottom + 40, left: 0, right: 0, paddingHorizontal: 20, alignItems: 'center', zIndex: 10 }}>
        <Txt style={{ fontSize: 17, fontWeight: '700', color: '#fff' }}>Наведи на QR-код ученика</Txt>
        <Txt style={{ fontSize: 13, color: '#fff', opacity: 0.75, marginTop: 6 }}>Чтобы отметить уход с урока</Txt>
        <Pressable onPress={() => setScanned({ name: 'Бахыт А.', time: '11:01', subject: 'Чтение' })} style={{ marginTop: 18, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.15)' }}>
          <Txt style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>Отметить вручную</Txt>
        </Pressable>
      </View>
    </View>
  );
}

// ═══ GRADE ENTRY ═══
// ═══ AI TEST UPLOAD ═══
export function TeacherAIUpload({ nav }) {
  const { c } = useTheme();
  const appState = useAppState();
  const [generating, setGenerating] = useState(false);
  const [done, setDone] = useState(false);
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!generating) return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 2000, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [generating]);

  if (done) {
    return (
      <Screen>
        <ScreenHeader title="Тест готов" back={() => nav.back()} />
        <View style={{ paddingHorizontal: 16, alignItems: 'center' }}>
          <HexBadge size={110} fill={c.green} icon="check" iconColor="#fff" iconSize={50} iconStrokeWidth={3} style={{ marginTop: 24 }} />
          <Txt style={{ fontSize: 24, fontWeight: '700', marginTop: 18, letterSpacing: -0.4 }}>5 вопросов готово</Txt>
          <Txt style={{ fontSize: 14, color: c.ink2, marginTop: 6, textAlign: 'center' }}>AI создал тест по материалам урока. Ученики увидят его сегодня.</Txt>
        </View>
        <Card style={{ marginHorizontal: 16, marginTop: 24, padding: 16 }}>
          <Txt style={{ fontSize: 11, color: c.ink3, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.3 }}>Превью</Txt>
          {AI_QUESTIONS.slice(0, 3).map((q, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 10 }}>
              <View style={{ width: 22, height: 22, borderRadius: 999, backgroundColor: c.blueSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Txt style={{ color: c.blue, fontSize: 11, fontWeight: '700' }}>{i + 1}</Txt>
              </View>
              <Txt style={{ flex: 1, fontSize: 13, fontWeight: '500' }}>{q.q}</Txt>
            </View>
          ))}
        </Card>
        <View style={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 100, flexDirection: 'row', gap: 8 }}>
          <PrimaryButton color="ghost" full={false} style={{ flex: 1 }} onPress={() => setDone(false)}>Изменить</PrimaryButton>
          <PrimaryButton color="green" full={false} style={{ flex: 1 }} onPress={() => { appState.toast('Тест отправлен классу'); nav.back(); }}>Отправить классу</PrimaryButton>
        </View>
      </Screen>
    );
  }

  if (generating) {
    const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
    return (
      <Screen>
        <ScreenHeader title="AI-тест" back={() => setGenerating(false)} />
        <View style={{ paddingHorizontal: 16, paddingTop: 40, alignItems: 'center' }}>
          <View style={{ width: 110, height: 110, alignItems: 'center', justifyContent: 'center' }}>
            <Animated.View style={{ position: 'absolute', transform: [{ rotate }] }}>
              <View style={{ width: 110, height: 110, borderRadius: 34, backgroundColor: c.red }} />
            </Animated.View>
            <Icon name="sparkle" size={48} color="#fff" />
          </View>
          <Txt style={{ fontSize: 22, fontWeight: '700', marginTop: 20 }}>AI читает материалы…</Txt>
          <Txt style={{ fontSize: 14, color: c.ink2, marginTop: 6, textAlign: 'center' }}>Создаём 5 вопросов на основе сказки</Txt>
          <View style={{ marginTop: 28, height: 6, borderRadius: 999, backgroundColor: c.bg2, overflow: 'hidden', width: 240 }}>
            <View style={{ width: '60%', height: '100%', backgroundColor: c.red }} />
          </View>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader title="AI-тест" back={() => nav.back()} />
      <GradCard colors={GRAD.red} style={{ marginHorizontal: 16, marginBottom: 16, borderRadius: 26 }} padding={22}>
        <HexBadge size={56} fill="rgba(255,255,255,0.20)" icon="sparkle" iconColor="#fff" iconSize={28} />
        <Txt style={{ fontSize: 22, fontWeight: '700', marginTop: 14, letterSpacing: -0.4 }}>Сгенерировать тест</Txt>
        <Txt style={{ fontSize: 13, opacity: 0.9, marginTop: 4 }}>Загрузите материалы — AI создаст тест</Txt>
      </GradCard>

      <SectionTitle title="Материалы урока" />
      <Card style={{ marginHorizontal: 16, marginBottom: 12, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="book" size={20} color={c.green} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt style={{ fontSize: 14, fontWeight: '600' }}>Сказка «Алдар-Косе»</Txt>
          <Txt style={{ fontSize: 12, color: c.ink3 }}>chteniye_4b_2.pdf · 1.2 МБ</Txt>
        </View>
        <Pill color="green"><Icon name="check" size={11} /></Pill>
      </Card>
      <Card style={{ marginHorizontal: 16, marginBottom: 12, padding: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: c.borderStrong }} onPress={() => appState.toast('Открываем файлы…')}>
        <View style={{ alignItems: 'center', padding: 8 }}>
          <Icon name="upload" size={28} color={c.ink3} />
          <Txt style={{ fontSize: 13, fontWeight: '600', marginTop: 8 }}>Загрузить ещё материал</Txt>
          <Txt style={{ fontSize: 11, color: c.ink3, marginTop: 4 }}>PDF, DOCX, изображения</Txt>
        </View>
      </Card>

      <SectionTitle title="Параметры теста" />
      <Card style={{ marginHorizontal: 16, marginBottom: 12, padding: 0 }}>
        <ProfileRow icon="grid" title="Тип" value="С выбором ответа" />
        <ProfileRow icon="target" title="Вопросов" value="5" />
        <ProfileRow icon="clock" title="Время" value="5 мин" />
        <ProfileRow icon="user" title="Класс" value="4 «Б»" last />
      </Card>

      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 100 }}>
        <PrimaryButton
          color="red"
          onPress={() => {
            setGenerating(true);
            setTimeout(() => { setGenerating(false); setDone(true); }, 2200);
          }}
        >
          <Icon name="sparkle" size={18} color="#fff" />
          <Txt style={{ fontSize: 16, fontWeight: '600', color: '#fff' }}> Сгенерировать тест</Txt>
        </PrimaryButton>
      </View>
    </Screen>
  );
}

// ═══ PROFILE ═══
const CLASS_COLORS = ['green', 'blue', 'red', 'gold'];

export function TeacherProfile({ nav, onSignOut }) {
  const bottomPad = useBottomChromePadding();
  const { c, dark, toggle } = useTheme();
  const { biometricsEnabled, biometricMeta, enableBiometrics, disableBiometrics } = useAuth();
  // Что учитель ведёт в этом году — из его назначений. Разовая замена сюда не попадает:
  // она даёт урок, а не класс, и в списке «мои классы» выглядела бы постоянной нагрузкой.
  const { displayName, assignments } = useMyProfile();
  const classes = assignments.map((a, i) => ({
    c: a.className,
    sub: a.subjectName,
    color: CLASS_COLORS[i % CLASS_COLORS.length],
  }));
  const subjectsLine = [...new Set(assignments.map((a) => a.subjectName))].join(' · ');

  const toggleBio = async () => {
    if (biometricsEnabled) await disableBiometrics();
    else if (biometricMeta.available) await enableBiometrics();
  };

  return (
    <Screen>
      <View style={{ paddingTop: 14, paddingHorizontal: 16, paddingBottom: 8, alignItems: 'center' }}>
        <Avatar name={displayName} size={86} color="red" />
        <Txt style={{ fontSize: 22, fontWeight: '700', marginTop: 12, letterSpacing: -0.3 }}>{displayName}</Txt>
        {subjectsLine ? (
          <Txt style={{ fontSize: 14, color: c.ink2, marginTop: 2 }}>{subjectsLine}</Txt>
        ) : null}
      </View>

      {/* Коды входа учеников — над «Моими классами», как в макете (Figma 2460:4109): это
          классное руководство, а не нагрузка по предметам. */}
      <HomeroomSection nav={nav} />

      <SectionTitle title="Мои классы" />
      <Card style={{ marginHorizontal: 16, marginBottom: 12, padding: 0 }}>
        {classes.length === 0 ? (
          <View style={{ paddingVertical: 18, paddingHorizontal: 16 }}>
            <Txt style={{ fontSize: 13, color: c.ink3 }}>
              Классов пока не назначили. Обратитесь к администратору школы.
            </Txt>
          </View>
        ) : null}
        {classes.map((cl, i) => (
          <View
            key={i}
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16, borderBottomWidth: i < classes.length - 1 ? 1 : 0, borderBottomColor: c.border, gap: 12 }}
          >
            <HexBadge size={40} fill={brandColor(c, cl.color)}>
              <Txt style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{cl.c}</Txt>
            </HexBadge>
            <View style={{ flex: 1 }}>
              <Txt style={{ fontSize: 14, fontWeight: '600' }}>{cl.c}</Txt>
              <Txt style={{ fontSize: 12, color: c.ink3 }}>{cl.sub}</Txt>
            </View>
          </View>
        ))}
      </Card>

      {/* Отзывы за месяц: месяцы и листы учителя. Из уведомления лист открывается сразу, а здесь — весь месяц. */}
      <SectionTitle title="Обратная связь" />
      <Card style={{ marginHorizontal: 16, marginBottom: 12, padding: 0 }}>
        <Pressable onPress={() => nav('feedback-write')}>
          <ProfileRow icon="chat" title="Отзывы за месяц" last />
        </Pressable>
      </Card>

      {/* Вход в сервисные и кадровые заявки — из профиля учителя. */}
      <SectionTitle title="Сервис" />
      <Card style={{ marginHorizontal: 16, marginBottom: 12, padding: 0 }}>
        <Pressable onPress={() => nav('service-requests')}>
          <ProfileRow icon="wrench" title="Сервисные заявки" last />
        </Pressable>
      </Card>

      <SectionTitle title="Кадровые заявки" />
      <Card style={{ marginHorizontal: 16, marginBottom: 12, padding: 0 }}>
        <Pressable onPress={() => nav('teacher-requests')}>
          <ProfileRow icon="calendar" title="Освобождения от уроков" last />
        </Pressable>
      </Card>

      <SectionTitle title="Настройки" />
      <Card style={{ marginHorizontal: 16, marginBottom: 12, padding: 0 }}>
        <Pressable onPress={toggle}>
          <ProfileRow icon="settings" title="Тёмная тема" value={dark ? 'Вкл' : 'Выкл'} />
        </Pressable>
        <Pressable onPress={toggleBio}>
          <ProfileRow
            icon="face"
            title={biometricMeta.title || 'Face ID'}
            value={biometricsEnabled ? 'Вкл' : biometricMeta.available ? 'Выкл' : 'Нет'}
            last
          />
        </Pressable>
      </Card>

      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: bottomPad }}>
        <Pressable onPress={onSignOut} style={{ padding: 14, alignItems: 'center' }}>
          <Txt style={{ color: c.red, fontWeight: '600', fontSize: 14 }}>Выйти</Txt>
        </Pressable>
      </View>
    </Screen>
  );
}
