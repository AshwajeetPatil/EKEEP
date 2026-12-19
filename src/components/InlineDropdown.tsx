// src/components/InlineDropdown.tsx
import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Check, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';

export interface DropdownOption {
  label: string;
  value: string;
}

interface InlineDropdownProps {
  label: string;
  value: string;
  options: DropdownOption[];
  onSelect: (value: string) => void;
  allowCustom?: boolean;
  customPlaceholder?: string;
  customKeyboardType?: 'default' | 'numeric' | 'decimal-pad';
}

export function InlineDropdown({
  label,
  value,
  options,
  onSelect,
  allowCustom = false,
  customPlaceholder = 'Enter custom value...',
  customKeyboardType = 'default',
}: InlineDropdownProps) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customDraft, setCustomDraft] = useState('');

  const matchedOption = options.find((o) => o.value === value);
  const displayLabel = matchedOption ? matchedOption.label : value || 'Select...';

  const handlePick = (val: string) => {
    setShowCustomInput(false);
    onSelect(val);
    setExpanded(false);
  };

  const handleApplyCustom = () => {
    const trimmed = customDraft.trim();
    if (!trimmed) return;
    onSelect(trimmed);
    setCustomDraft('');
    setShowCustomInput(false);
    setExpanded(false);
  };

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <TouchableOpacity
        activeOpacity={0.8}
        style={[
          styles.trigger,
          { backgroundColor: colors.surface, borderColor: colors.border },
          expanded && {
            borderColor: colors.primaryAccent,
            borderBottomLeftRadius: 4,
            borderBottomRightRadius: 4,
          },
        ]}
        onPress={() => setExpanded((prev) => !prev)}
      >
        <Text style={[styles.triggerText, { color: colors.textPrimary }]} numberOfLines={1}>
          {displayLabel}
        </Text>
        {expanded ? (
          <ChevronUp size={18} color={colors.primaryAccent} />
        ) : (
          <ChevronDown size={18} color={colors.textSecondary} />
        )}
      </TouchableOpacity>

      {expanded && (
        <View
          style={[
            styles.menu,
            { backgroundColor: colors.surface, borderColor: colors.primaryAccent },
          ]}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value && !showCustomInput;
            return (
              <TouchableOpacity
                key={opt.value}
                style={[
                  styles.optionRow,
                  { borderTopColor: colors.surfaceMuted },
                  isSelected && { backgroundColor: colors.primaryAccentLight },
                ]}
                onPress={() => handlePick(opt.value)}
              >
                <Text
                  style={[
                    styles.optionText,
                    { color: colors.textPrimary },
                    isSelected && { fontWeight: '700', color: colors.primaryAccent },
                  ]}
                >
                  {opt.label}
                </Text>
                {isSelected ? <Check size={15} color={colors.primaryAccent} /> : null}
              </TouchableOpacity>
            );
          })}

          {allowCustom && (
            <View style={[styles.customSection, { borderTopColor: colors.surfaceMuted }]}>
              {!showCustomInput ? (
                <TouchableOpacity
                  style={[styles.optionRow, { borderTopColor: colors.surfaceMuted }]}
                  onPress={() => setShowCustomInput(true)}
                >
                  <Text style={[styles.customTriggerText, { color: colors.primaryAccent }]}>
                    + Custom...
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.customInputRow}>
                  <TextInput
                    style={[
                      styles.customInput,
                      {
                        backgroundColor: colors.bg,
                        color: colors.textPrimary,
                        borderColor: colors.border,
                      },
                    ]}
                    placeholder={customPlaceholder}
                    placeholderTextColor={colors.textMuted}
                    keyboardType={customKeyboardType}
                    value={customDraft}
                    onChangeText={setCustomDraft}
                    onSubmitEditing={handleApplyCustom}
                    autoFocus
                  />
                  <TouchableOpacity
                    style={[styles.applyBtn, { backgroundColor: colors.primaryAccent }]}
                    onPress={handleApplyCustom}
                  >
                    <Text style={styles.applyBtnText}>Set</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 10 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  triggerText: { flex: 1, fontSize: 15, fontWeight: '600' },
  menu: {
    borderWidth: 1,
    borderTopWidth: 0,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    overflow: 'hidden',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopWidth: 1,
  },
  optionText: { fontSize: 14, fontWeight: '500' },
  customSection: { borderTopWidth: 1 },
  customTriggerText: { fontSize: 14, fontWeight: '700' },
  customInputRow: { flexDirection: 'row', gap: 8, padding: 10 },
  customInput: {
    flex: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    borderWidth: 1,
  },
  applyBtn: { paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center' },
  applyBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
});
