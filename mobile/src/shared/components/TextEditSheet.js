import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  View,
  ScrollView,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { Txt } from './Txt';
import { PrimaryButton } from './ui';
import { RichTextField } from './RichTextField';

/**
 * Bottom sheet для правки одного текстового поля: тема урока, комментарий для учеников,
 * комментарий к отметке посещаемости.
 *
 * Все они живут по одним правилам, поэтому шит один, а различия приходят пропсами:
 * заголовок, лимит символов, число строк. Пустое значение не сохраняется — «стереть»
 * это отдельное действие «Удалить», а не сохранение пустой строки: у полей, которые
 * бэк не принимает пустыми, иначе получалась бы кнопка «Сохранить», ведущая к 400.
 *
 * `keyboardType`, `saveLabel`, `autoFocus` и `submitOnReturn` нужны полям, которые не про текст:
 * номер страницы в просмотре учебника вводится цифровой клавиатурой, кнопка у него «Перейти»,
 * а «Готово» на клавиатуре сразу переходит. У темы и комментария отправка по «Готово»
 * выключена, как и была: там это правка текста, а не команда.
 *
 * `readOnly` — тот же шит без права правки: комментарий в листе посещаемости виден и
 * тому, кто заполнять уже не может (бывший заместитель, закрытый период). Отдельный
 * компонент под просмотр разошёлся бы с этим по вёрстке при первой же правке.
 *
 * `embeds` — поле учебного текста с рисунками и файлами внутри (CONTENT-EMBED-001,
 * комментарий для учеников): вместо строки ввода — `RichTextField`, описания уже стоящих
 * вставок приходят этим пропом. Пока файл грузится, шит не сохраняет и не закрывается —
 * иначе загруженный файл не попал бы в текст. `invalidEmbedId` — файл, который отклонил сервер.
 *
 * `allowEmpty` — текст необязателен (сообщение к запросу родителю): кнопка доступна и с пустым полем.
 */
export function TextEditSheet({
  visible,
  title,
  label,
  placeholder,
  initialValue = '',
  maxLength,
  multiline = false,
  readOnly = false,
  keyboardType = 'default',
  saveLabel = 'Сохранить',
  autoFocus = false,
  submitOnReturn = false,
  allowEmpty = false,
  saving = false,
  error = null,
  embeds,
  invalidEmbedId = null,
  onSave,
  onDelete,
  onClose,
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [value, setValue] = useState(initialValue);
  const [uploading, setUploading] = useState(false);
  const rich = embeds !== undefined && !readOnly;

  // Каждое открытие начинается с актуального значения: шит переиспользуется
  // разными полями, а состояние в нём одно.
  useEffect(() => {
    if (visible) setValue(initialValue || '');
  }, [visible, initialValue]);

  const trimmed = value.trim();
  const canSave = (allowEmpty || trimmed.length > 0) && !saving && !uploading;
  const hadValue = Boolean((initialValue || '').trim());
  const close = saving || uploading ? undefined : onClose;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close ?? (() => {})}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.35)', justifyContent: 'flex-end' }}
          onPress={close}
        >
          <Pressable
            onPress={(e) => e.stopPropagation?.()}
            style={{
              backgroundColor: c.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              paddingTop: 8,
              paddingHorizontal: 16,
              paddingBottom: Math.max(24, insets.bottom + 12),
              gap: 14,
            }}
          >
            <View style={{ alignItems: 'center', paddingVertical: 4 }}>
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.stripeIdle }} />
            </View>

            <Txt style={{ fontSize: 17, fontWeight: '700', color: c.ink }}>{title}</Txt>

            <View style={{ gap: 6 }}>
              <Txt
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color: c.inkMuted,
                  textTransform: 'uppercase',
                  letterSpacing: 0.3,
                }}
              >
                {label}
              </Txt>
              {rich ? (
                <ScrollView
                  style={{ maxHeight: Math.max(240, height * 0.5) }}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{ gap: 6 }}
                >
                  <RichTextField
                    value={value}
                    onChangeText={setValue}
                    embeds={embeds}
                    placeholder={placeholder}
                    maxLength={maxLength}
                    editable={!saving}
                    minHeight={120}
                    inputStyle={{ borderRadius: 14, backgroundColor: c.surface2, fontSize: 14 }}
                    onBusyChange={setUploading}
                    invalidEmbedId={invalidEmbedId}
                  />
                </ScrollView>
              ) : (
                <TextInput
                  value={value}
                  onChangeText={setValue}
                  placeholder={placeholder}
                  placeholderTextColor={c.ink3}
                  editable={!saving && !readOnly}
                  multiline={multiline}
                  keyboardType={keyboardType}
                  autoFocus={autoFocus}
                  onSubmitEditing={submitOnReturn && !multiline ? () => canSave && onSave(trimmed) : undefined}
                  maxLength={maxLength}
                  textAlignVertical={multiline ? 'top' : 'center'}
                  style={{
                    minHeight: multiline ? 120 : 48,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: c.border,
                    backgroundColor: c.surface2,
                    paddingHorizontal: 14,
                    paddingVertical: 12,
                    fontSize: 14,
                    color: readOnly ? c.ink2 : c.ink,
                  }}
                />
              )}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                {error ? (
                  <Txt style={{ flex: 1, fontSize: 12, color: c.red }}>{error}</Txt>
                ) : (
                  <View style={{ flex: 1 }} />
                )}
                {maxLength && !readOnly ? (
                  <Txt style={{ fontSize: 12, color: c.ink3 }}>{`${value.length}/${maxLength}`}</Txt>
                ) : null}
              </View>
            </View>

            {readOnly ? (
              <PrimaryButton color="ghost" onPress={onClose}>Закрыть</PrimaryButton>
            ) : (
              <PrimaryButton color="blue" onPress={() => canSave && onSave(trimmed)} disabled={!canSave}>
                {saving ? <ActivityIndicator color="#fff" /> : saveLabel}
              </PrimaryButton>
            )}

            {!readOnly && hadValue && onDelete ? (
              <Pressable
                accessibilityRole="button"
                onPress={saving ? undefined : onDelete}
                style={{ height: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <Txt style={{ fontSize: 14, fontWeight: '600', color: c.red }}>Удалить</Txt>
              </Pressable>
            ) : null}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
