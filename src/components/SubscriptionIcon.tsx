// src/components/SubscriptionIcon.tsx
import React, { memo } from 'react';
import {
  Cloud,
  CreditCard,
  Crown,
  Dumbbell,
  Film,
  Headphones,
  Music,
  Palette,
  Play,
  Sparkles,
  Star,
  Tv,
  Utensils,
  Wifi,
} from 'lucide-react-native';
import { getBrandMeta } from '../utils/presets';

interface SubscriptionIconProps {
  title: string;
  size?: number;
}

export const SubscriptionIcon = memo(function SubscriptionIcon({
  title,
  size = 16,
}: SubscriptionIconProps) {
  const { iconKey, color } = getBrandMeta(title);

  switch (iconKey) {
    case 'play':
      return <Play size={size} color={color} />;
    case 'music':
      return <Music size={size} color={color} />;
    case 'film':
      return <Film size={size} color={color} />;
    case 'tv':
      return <Tv size={size} color={color} />;
    case 'star':
      return <Star size={size} color={color} />;
    case 'cloud':
      return <Cloud size={size} color={color} />;
    case 'sparkles':
      return <Sparkles size={size} color={color} />;
    case 'utensils':
      return <Utensils size={size} color={color} />;
    case 'crown':
      return <Crown size={size} color={color} />;
    case 'headphones':
      return <Headphones size={size} color={color} />;
    case 'palette':
      return <Palette size={size} color={color} />;
    case 'dumbbell':
      return <Dumbbell size={size} color={color} />;
    case 'wifi':
      return <Wifi size={size} color={color} />;
    case 'card':
    default:
      return <CreditCard size={size} color={color} />;
  }
});
