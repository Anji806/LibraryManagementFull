import { Ionicons } from '@expo/vector-icons';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { deleteProfilePhoto, uploadProfilePhoto } from '@/services/userService';
import { useAuthStore } from '@/store/authStore';
import type { AuthUser } from '@/types/api';
import { getApiErrorMessage } from '@/utils/errors';
import { Button } from '../button';
import { FormSheet } from '../staff/form-sheet';
import { ThemedText } from '../themed-text';
import { UserAvatar } from '../user-avatar';

const MAX_DIMENSION = 800;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

type DraftPhoto = {
  uri: string;
  width: number;
  height: number;
  sizeBytes?: number;
};

type PermissionIssue = {
  kind: 'camera' | 'gallery';
  message: string;
  canAskAgain: boolean;
};

type Props = {
  user: AuthUser;
  onClose: () => void;
};

function formatSize(bytes?: number): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function ProfilePhotoSheet({ user, onClose }: Props) {
  const theme = useTheme();
  const updateUser = useAuthStore((state) => state.updateUser);

  const [draft, setDraft] = useState<DraftPhoto | null>(null);
  const [processing, setProcessing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [permissionIssue, setPermissionIssue] = useState<PermissionIssue | null>(null);

  const busy = processing || uploading || removing;
  const hasPhoto = Boolean(user.profilePhotoUrl);

  async function ensurePermission(kind: 'camera' | 'gallery'): Promise<boolean> {
    if (Platform.OS === 'web') return true;

    if (kind === 'camera') {
      const current = await ImagePicker.getCameraPermissionsAsync();
      if (current.granted) return true;

      const requested = await ImagePicker.requestCameraPermissionsAsync();
      if (requested.granted) return true;

      setPermissionIssue({
        kind: 'camera',
        canAskAgain: requested.canAskAgain,
        message: requested.canAskAgain
          ? 'Camera access is needed to take a new profile photo.'
          : 'Camera permission was denied. Enable Camera access in device settings to take a photo.',
      });
      return false;
    }

    const current = await ImagePicker.getMediaLibraryPermissionsAsync();
    if (current.granted) return true;

    const requested = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (requested.granted) return true;

    setPermissionIssue({
      kind: 'gallery',
      canAskAgain: requested.canAskAgain,
      message: requested.canAskAgain
        ? 'Photo library access is needed to choose a profile picture.'
        : 'Photo library permission was denied. Enable Photos access in device settings to pick a picture.',
    });
    return false;
  }

  async function pickFrom(kind: 'camera' | 'gallery') {
    setError('');
    setPermissionIssue(null);

    try {
      const allowed = await ensurePermission(kind);
      if (!allowed) return;

      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      };

      const result =
        kind === 'camera'
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);

      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      setProcessing(true);

      const actions: ImageManipulator.Action[] = [];
      if (asset.width > MAX_DIMENSION || asset.height > MAX_DIMENSION) {
        actions.push(
          asset.width >= asset.height
            ? { resize: { width: MAX_DIMENSION } }
            : { resize: { height: MAX_DIMENSION } },
        );
      }

      const optimized = await ImageManipulator.manipulateAsync(asset.uri, actions, {
        compress: 0.8,
        format: ImageManipulator.SaveFormat.JPEG,
      });

      let sizeBytes: number | undefined;
      try {
        if (Platform.OS !== 'web') {
          const file = new File(optimized.uri);
          if (file.exists && file.size > 0) sizeBytes = file.size;
        }
      } catch {
        /* size hint is optional */
      }

      if (sizeBytes && sizeBytes > MAX_UPLOAD_BYTES) {
        setError('This image is still too large after compression. Please pick a smaller photo.');
        return;
      }

      setDraft({
        uri: optimized.uri,
        width: optimized.width,
        height: optimized.height,
        sizeBytes,
      });
    } catch (e) {
      setError(getApiErrorMessage(e, 'Could not prepare the selected image. Please try again.'));
    } finally {
      setProcessing(false);
    }
  }

  async function saveDraft() {
    if (!draft) return;
    setUploading(true);
    setProgress(null);
    setError('');

    try {
      let webBlob: Blob | undefined;
      if (Platform.OS === 'web') {
        const res = await fetch(draft.uri);
        webBlob = await res.blob();
      }

      const updated = await uploadProfilePhoto(
        {
          uri: draft.uri,
          name: `profile-${user.userId}.jpg`,
          mimeType: 'image/jpeg',
          file: webBlob,
        },
        setProgress,
      );

      await updateUser({ profilePhotoUrl: updated.profilePhotoUrl ?? null });
      onClose();
    } catch (e) {
      setError(getApiErrorMessage(e, 'Could not upload your profile photo. Please try again.'));
    } finally {
      setUploading(false);
      setProgress(null);
    }
  }

  function confirmRemove() {
    Alert.alert('Remove profile photo?', 'Your profile will return to showing your initials.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setRemoving(true);
            setError('');
            try {
              await deleteProfilePhoto();
              await updateUser({ profilePhotoUrl: null });
              onClose();
            } catch (e) {
              setError(getApiErrorMessage(e, 'Could not remove your profile photo.'));
            } finally {
              setRemoving(false);
            }
          })();
        },
      },
    ]);
  }

  const sizeLabel = draft ? formatSize(draft.sizeBytes) : null;

  return (
    <FormSheet
      title={draft ? 'Preview profile photo' : 'Profile photo'}
      subtitle={draft ? 'Make sure your photo looks right before saving' : user.fullName}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        draft ? (
          <>
            <Button
              title={uploading && progress !== null ? `Uploading ${progress}%…` : uploading ? 'Saving photo…' : 'Save photo'}
              icon="checkmark-circle-outline"
              onPress={() => void saveDraft()}
              loading={uploading && progress === null}
              disabled={busy}
            />
            <Button
              title="Choose another"
              variant="secondary"
              disabled={busy}
              onPress={() => {
                setError('');
                setDraft(null);
              }}
            />
            <Button title="Cancel" variant="ghost" disabled={busy} onPress={onClose} />
          </>
        ) : (
          <Button title="Done" variant="ghost" disabled={busy} onPress={onClose} />
        )
      }>
      {/* Framed avatar / draft preview */}
      <View style={[styles.previewCard, Shadow.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        <View style={[styles.previewRing, { borderColor: draft ? theme.accent : theme.primarySoft }]}>
          {processing ? (
            <View style={[styles.processingBox, { backgroundColor: theme.backgroundSelected }]}>
              <ActivityIndicator color={theme.primary} />
            </View>
          ) : draft ? (
            <Image
              source={{ uri: draft.uri }}
              style={styles.previewImage}
              contentFit="cover"
              transition={150}
              accessibilityLabel="Selected profile photo preview"
            />
          ) : (
            <UserAvatar fullName={user.fullName} profilePhotoUrl={user.profilePhotoUrl} size={112} />
          )}
        </View>

        {processing ? (
          <ThemedText type="caption" themeColor="textSecondary">
            Optimizing photo…
          </ThemedText>
        ) : draft ? (
          <View style={styles.metaWrap}>
            <View style={[styles.readyPill, { backgroundColor: theme.primarySoft }]}>
              <Ionicons name="sparkles-outline" size={14} color={theme.primary} />
              <ThemedText type="captionStrong" style={{ color: theme.primary }}>
                Preview ready
              </ThemedText>
            </View>
            <ThemedText type="caption" themeColor="textSecondary">
              {draft.width} × {draft.height} px{sizeLabel ? ` · ${sizeLabel}` : ''}
            </ThemedText>
          </View>
        ) : (
          <ThemedText type="caption" themeColor="textSecondary" style={styles.center}>
            {hasPhoto ? 'Your current profile picture' : 'No profile picture set yet'}
          </ThemedText>
        )}
      </View>

      {/* Permission denied notice */}
      {permissionIssue ? (
        <View
          accessibilityRole="alert"
          style={[styles.noticeCard, { backgroundColor: theme.backgroundSelected, borderColor: theme.warning }]}>
          <View style={styles.noticeRow}>
            <Ionicons name="shield-outline" size={20} color={theme.warning} />
            <ThemedText type="captionStrong" style={[styles.noticeTitle, { color: theme.text }]}>
              {permissionIssue.kind === 'camera' ? 'Camera permission required' : 'Photo library permission required'}
            </ThemedText>
          </View>
          <ThemedText type="caption" themeColor="textSecondary">
            {permissionIssue.message}
          </ThemedText>
          <View style={styles.noticeActions}>
            <Button
              title="Open settings"
              variant="secondary"
              compact
              icon="settings-outline"
              onPress={() => void Linking.openSettings()}
            />
            <Button
              title={permissionIssue.canAskAgain ? 'Try again' : 'Dismiss'}
              variant="ghost"
              compact
              onPress={() => {
                const kind = permissionIssue.kind;
                const retry = permissionIssue.canAskAgain;
                setPermissionIssue(null);
                if (retry) void pickFrom(kind);
              }}
            />
          </View>
        </View>
      ) : null}

      {/* Upload / preparation error */}
      {error ? (
        <View
          accessibilityRole="alert"
          style={[styles.noticeCard, { backgroundColor: theme.backgroundSelected, borderColor: theme.danger }]}>
          <View style={styles.noticeRow}>
            <Ionicons name="alert-circle-outline" size={20} color={theme.danger} />
            <ThemedText type="captionStrong" style={[styles.noticeTitle, { color: theme.danger }]}>
              Could not update photo
            </ThemedText>
          </View>
          <ThemedText type="caption" themeColor="textSecondary">
            {error}
          </ThemedText>
        </View>
      ) : null}

      {/* Source options (shown before a draft is picked) */}
      {!draft ? (
        <View style={[styles.optionsCard, Shadow.card, { backgroundColor: theme.backgroundElement }]}>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void pickFrom('camera')}
            style={({ pressed }) => [styles.optionRow, pressed && { opacity: 0.78 }, busy && styles.disabled]}>
            <View style={[styles.optionIcon, { backgroundColor: theme.primarySoft }]}>
              <Ionicons name="camera-outline" size={20} color={theme.primary} />
            </View>
            <View style={styles.optionText}>
              <ThemedText type="bodyStrong">Take Photo</ThemedText>
              <ThemedText type="caption" themeColor="textSecondary">
                Use your camera to capture a new picture
              </ThemedText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
          </Pressable>

          <View style={[styles.divider, { backgroundColor: theme.border }]} />

          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void pickFrom('gallery')}
            style={({ pressed }) => [styles.optionRow, pressed && { opacity: 0.78 }, busy && styles.disabled]}>
            <View style={[styles.optionIcon, { backgroundColor: theme.primarySoft }]}>
              <Ionicons name="images-outline" size={20} color={theme.primary} />
            </View>
            <View style={styles.optionText}>
              <ThemedText type="bodyStrong">Choose from Gallery</ThemedText>
              <ThemedText type="caption" themeColor="textSecondary">
                Select a photo from your device library
              </ThemedText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
          </Pressable>

          {hasPhoto ? (
            <>
              <View style={[styles.divider, { backgroundColor: theme.border }]} />
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={confirmRemove}
                style={({ pressed }) => [styles.optionRow, pressed && { opacity: 0.78 }, busy && styles.disabled]}>
                <View style={[styles.optionIcon, { backgroundColor: theme.backgroundSelected }]}>
                  {removing ? (
                    <ActivityIndicator size="small" color={theme.danger} />
                  ) : (
                    <Ionicons name="trash-outline" size={20} color={theme.danger} />
                  )}
                </View>
                <View style={styles.optionText}>
                  <ThemedText type="bodyStrong" style={{ color: theme.danger }}>
                    {removing ? 'Removing photo…' : 'Remove Current Photo'}
                  </ThemedText>
                  <ThemedText type="caption" themeColor="textSecondary">
                    Revert back to your initials avatar
                  </ThemedText>
                </View>
              </Pressable>
            </>
          ) : null}
        </View>
      ) : null}
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  previewCard: {
    alignItems: 'center',
    gap: 10,
    padding: 20,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  previewRing: {
    padding: 4,
    borderRadius: 64,
    borderWidth: 2,
  },
  previewImage: {
    width: 112,
    height: 112,
    borderRadius: 56,
  },
  processingBox: {
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaWrap: {
    alignItems: 'center',
    gap: 4,
  },
  readyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  center: {
    textAlign: 'center',
  },
  noticeCard: {
    padding: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: 8,
  },
  noticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noticeTitle: {
    flex: 1,
  },
  noticeActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  optionsCard: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
  },
  optionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: {
    flex: 1,
    gap: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 66,
  },
  disabled: {
    opacity: 0.55,
  },
});
