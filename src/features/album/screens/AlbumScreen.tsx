import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { VideoView, useVideoPlayer } from 'expo-video';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { supabase } from '../../../lib/supabase';
import { confirmAction, showMessage, showToast } from '../../auth/utils/feedback';

type AlbumRole = 'Executive' | 'Coordinator' | 'Participant';
type AccessLevel = 'no_access' | 'view_only' | 'can_edit';

type AlbumFolder = {
  id: string;
  organization_id: string;
  division_id: string | null;
  name: string;
  created_by: string | null;
  created_at: string;
  access_control_enabled: boolean;
  divisionName: string;
};

type AlbumMedia = {
  id: string;
  organization_id: string;
  folder_id: string | null;
  uploaded_by: string | null;
  file_name: string;
  file_path: string;
  media_type: 'image' | 'video';
  mime_type: string;
  file_size: number | null;
  created_at: string;
  signedUrl?: string;
};

type DivisionOption = {
  id: string;
  name: string;
};

type FolderDivisionAccess = {
  folder_id: string;
  division_id: string;
  access_level: AccessLevel;
};

interface AlbumScreenProps {
  organizationId: string;
  divisionId: string | null;
  role: AlbumRole;
  onBack: () => void;
}

const BUCKET_NAME = 'organization-albums';
const SIGNED_URL_DURATION = 60 * 60;

async function readAlbumFile(
  uri: string,
  file?: Blob | null,
): Promise<{ body: Blob | ArrayBuffer; size: number }> {
  if (Platform.OS === 'web' && file && file.size > 0) {
    return { body: file, size: file.size };
  }

  if (Platform.OS === 'web') {
    const response = await fetch(uri);
    if (!response.ok) {
      throw new Error('Could not read the selected file.');
    }
    const blob = await response.blob();
    if (!blob.size) {
      throw new Error('The selected file is empty or could not be read.');
    }
    return { body: blob, size: blob.size };
  }

  const base64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
  if (!base64) {
    throw new Error('The selected file is empty or could not be read.');
  }

  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return { body: bytes.buffer, size: bytes.byteLength };
}

const ACCESS_OPTIONS: {
  value: AccessLevel;
  label: string;
  description: string;
}[] = [
  {
    value: 'no_access',
    label: 'No Access',
    description: 'This Division cannot see this folder.',
  },
  {
    value: 'view_only',
    label: 'View Only',
    description: 'Can view and download media, but cannot upload or manage it.',
  },
  {
    value: 'can_edit',
    label: 'Can Edit',
    description: 'Can view and upload media to this folder.',
  },
];

export function AlbumScreen({
  organizationId,
  divisionId,
  role,
  onBack,
}: AlbumScreenProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [folders, setFolders] = useState<AlbumFolder[]>([]);
  const [divisions, setDivisions] = useState<DivisionOption[]>([]);
  const [folderAccess, setFolderAccess] = useState<FolderDivisionAccess[]>([]);
  const [media, setMedia] = useState<AlbumMedia[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<AlbumFolder | null>(null);
  const [selectedMedia, setSelectedMedia] = useState<AlbumMedia | null>(null);
  const [mediaFilter, setMediaFilter] = useState<'all' | 'image' | 'video'>('all');

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [savingFolder, setSavingFolder] = useState(false);
  const [savingRename, setSavingRename] = useState(false);
  const [savingAccess, setSavingAccess] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const [folderModalVisible, setFolderModalVisible] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [selectedDivisionId, setSelectedDivisionId] = useState<string | null>(null);

  const [renameModalVisible, setRenameModalVisible] = useState(false);
  const [renamingFolder, setRenamingFolder] = useState<AlbumFolder | null>(null);
  const [renameFolderName, setRenameFolderName] = useState('');

  const [accessModalVisible, setAccessModalVisible] = useState(false);
  const [accessFolder, setAccessFolder] = useState<AlbumFolder | null>(null);
  const [accessLevels, setAccessLevels] = useState<Record<string, AccessLevel>>({});

  const isExecutive = role === 'Executive';
  const isCoordinator = role === 'Coordinator';
  const canCreateFolder = isExecutive || isCoordinator;

  const filteredMedia = useMemo(() => {
    if (mediaFilter === 'all') return media;
    return media.filter((item) => item.media_type === mediaFilter);
  }, [media, mediaFilter]);

  const videoPlayer = useVideoPlayer(
    selectedMedia?.media_type === 'video' && selectedMedia.signedUrl
      ? selectedMedia.signedUrl
      : null,
    (player) => {
      player.loop = true;
    },
  );

  useEffect(() => {
    if (selectedMedia?.media_type === 'video' && selectedMedia.signedUrl) {
      videoPlayer.play();
    } else {
      videoPlayer.pause();
    }
  }, [
    selectedMedia?.id,
    selectedMedia?.media_type,
    selectedMedia?.signedUrl,
    videoPlayer,
  ]);

  const getFolderAccessLevel = (folder: AlbumFolder): AccessLevel => {
    if (isExecutive) return 'can_edit';

    if (!folder.access_control_enabled) {
      if (isCoordinator) {
        return folder.division_id !== null && folder.division_id === divisionId
          ? 'can_edit'
          : 'view_only';
      }

      return folder.division_id === null || folder.division_id === divisionId
        ? 'can_edit'
        : 'view_only';
    }

    if (
      isCoordinator &&
      currentUserId &&
      folder.created_by === currentUserId &&
      folder.division_id !== null &&
      folder.division_id === divisionId
    ) {
      return 'can_edit';
    }

    const access = folderAccess.find(
      (entry) =>
        entry.folder_id === folder.id &&
        entry.division_id === divisionId,
    );

    return access?.access_level ?? 'no_access';
  };

  const canViewFolder = (folder: AlbumFolder) => {
    return getFolderAccessLevel(folder) !== 'no_access';
  };

  const canUploadToFolder = (folder: AlbumFolder) => {
    return getFolderAccessLevel(folder) === 'can_edit';
  };

  const canDeleteMedia = (item: AlbumMedia) => {
    if (isExecutive) return true;
    if (!isCoordinator) return false;

    const folder = folders.find((entry) => entry.id === item.folder_id);

    return Boolean(
      folder &&
      canUploadToFolder(folder),
    );
  };

  const canManageFolder = (folder: AlbumFolder) => {
    if (isExecutive) return true;
    if (!isCoordinator) return false;

    return canUploadToFolder(folder);
  };

  const canDeleteFolder = (folder: AlbumFolder) => {
    return canManageFolder(folder);
  };

  const canRenameFolder = (folder: AlbumFolder) => {
    return canManageFolder(folder);
  };

  const navigatePreview = (direction: -1 | 1) => {
    if (!selectedMedia || filteredMedia.length < 2) return;

    const currentIndex = filteredMedia.findIndex(
      (item) => item.id === selectedMedia.id,
    );

    if (currentIndex < 0) return;

    const nextIndex =
      (currentIndex + direction + filteredMedia.length) %
      filteredMedia.length;

    setSelectedMedia(filteredMedia[nextIndex]);
  };

  const previewPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gestureState) =>
          Math.abs(gestureState.dx) > 25 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy),
        onPanResponderRelease: (_event, gestureState) => {
          if (gestureState.dx < -55) navigatePreview(1);
          if (gestureState.dx > 55) navigatePreview(-1);
        },
      }),
    [filteredMedia, selectedMedia?.id],
  );

  const loadAlbum = useCallback(async () => {
    setLoading(true);

    try {
      const [folderResult, divisionResult] = await Promise.all([
        supabase
          .from('album_folders')
          .select(
            'id, organization_id, division_id, name, created_by, created_at, access_control_enabled',
          )
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: false }),

        supabase
          .from('divisions')
          .select('id, name')
          .eq('organization_id', organizationId)
          .order('name'),
      ]);

      if (folderResult.error) throw folderResult.error;
      if (divisionResult.error) throw divisionResult.error;

      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      setCurrentUserId(userData.user?.id ?? null);

      const divisionRows = (divisionResult.data ?? []) as DivisionOption[];

      const divisionMap = new Map(
        divisionRows.map((division) => [division.id, division.name]),
      );

      const folderRows = (folderResult.data ?? []) as Omit<
        AlbumFolder,
        'divisionName'
      >[];

      const mappedFolders: AlbumFolder[] = folderRows.map((folder) => ({
        ...folder,
        divisionName: folder.division_id
          ? divisionMap.get(folder.division_id) ?? 'Unknown division'
          : 'General organization',
      }));

      setDivisions(divisionRows);
      setFolders(mappedFolders);

      if (mappedFolders.length > 0) {
        const folderIds = mappedFolders.map((folder) => folder.id);

        const { data: accessRows, error: accessError } = await supabase
          .from('album_folder_division_access')
          .select('folder_id, division_id, access_level')
          .in('folder_id', folderIds);

        if (accessError) throw accessError;

        setFolderAccess((accessRows ?? []) as FolderDivisionAccess[]);
      } else {
        setFolderAccess([]);
      }

      setSelectedFolder((current) => {
        if (!current) return null;

        return mappedFolders.find((folder) => folder.id === current.id) ?? null;
      });

      setAccessFolder((current) => {
        if (!current) return null;

        return mappedFolders.find((folder) => folder.id === current.id) ?? null;
      });
    } catch (error) {
      showMessage(
        'Could not load album',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  const loadFolderMedia = useCallback(
    async (folder: AlbumFolder) => {
      setLoading(true);

      try {
        const { data, error } = await supabase
          .from('album_media')
          .select(
            'id, organization_id, folder_id, uploaded_by, file_name, file_path, media_type, mime_type, file_size, created_at',
          )
          .eq('organization_id', organizationId)
          .eq('folder_id', folder.id)
          .order('created_at', { ascending: false });

        if (error) throw error;

        const rows = (data ?? []) as AlbumMedia[];

        const mediaWithUrls = await Promise.all(
          rows.map(async (item) => {
            const { data: signedData, error: signedError } = await supabase
              .storage
              .from(BUCKET_NAME)
              .createSignedUrl(item.file_path, SIGNED_URL_DURATION);

            if (signedError) {
              console.error(
                'Could not create signed URL:',
                signedError.message,
              );
              return item;
            }

            return {
              ...item,
              signedUrl: signedData.signedUrl,
            };
          }),
        );

        setMedia(mediaWithUrls);
      } catch (error) {
        showMessage(
          'Could not load media',
          error instanceof Error ? error.message : 'Please try again.',
        );
      } finally {
        setLoading(false);
      }
    },
    [organizationId],
  );

  useEffect(() => {
    void loadAlbum();
  }, [loadAlbum]);

  useEffect(() => {
    if (selectedFolder) {
      void loadFolderMedia(selectedFolder);
    } else {
      setMedia([]);
    }
  }, [selectedFolder?.id, loadFolderMedia]);

  const openCreateFolder = () => {
    setFolderName('');
    setSelectedDivisionId(isCoordinator ? divisionId : null);
    setFolderModalVisible(true);
  };

  const createFolder = async () => {
    const trimmedName = folderName.trim();

    if (!trimmedName) {
      showMessage('Folder name required', 'Enter a name for this folder.');
      return;
    }

    if (isCoordinator && !divisionId) {
      showMessage(
        'No division assigned',
        'Ask an Executive to assign you to a division first.',
      );
      return;
    }

    if (isCoordinator && selectedDivisionId !== divisionId) {
      showMessage(
        'Permission denied',
        'You can only create folders for your own division.',
      );
      return;
    }

    setSavingFolder(true);

    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError || !userData.user) {
        throw new Error(userError?.message ?? 'Please sign in again.');
      }

      const { error: insertError } = await supabase
        .from('album_folders')
        .insert({
          organization_id: organizationId,
          division_id: isCoordinator ? divisionId : selectedDivisionId,
          name: trimmedName,
          created_by: userData.user.id,
          access_control_enabled: true,
        })
        .select('id')
        .single();

      if (insertError) throw insertError;

      setFolderModalVisible(false);
      setFolderName('');

      await loadAlbum();

      showMessage(
        'Folder created',
        isExecutive
          ? `${trimmedName} has been created. Set division access with Access on the folder card.`
          : `${trimmedName} has been created. You have Can Edit access to this folder.`,
      );
    } catch (error) {
      showMessage(
        'Could not create folder',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setSavingFolder(false);
    }
  };

  const openAccessSettings = (folder: AlbumFolder) => {
    if (!isExecutive) {
      showMessage('Permission denied', 'Only Executives can manage folder access.');
      return;
    }

    const initialLevels: Record<string, AccessLevel> = {};

    divisions.forEach((division) => {
      const existingAccess = folderAccess.find(
        (entry) =>
          entry.folder_id === folder.id &&
          entry.division_id === division.id,
      );

      initialLevels[division.id] =
        existingAccess?.access_level ?? 'no_access';
    });

    setAccessFolder(folder);
    setAccessLevels(initialLevels);
    setAccessModalVisible(true);
  };

  const updateAccessLevel = (
    divisionIdToUpdate: string,
    accessLevel: AccessLevel,
  ) => {
    setAccessLevels((current) => ({
      ...current,
      [divisionIdToUpdate]: accessLevel,
    }));
  };

  const saveAccessSettings = async () => {
    if (!accessFolder || !isExecutive) return;

    setSavingAccess(true);

    try {
      const accessRows = divisions.map((division) => ({
        folder_id: accessFolder.id,
        division_id: division.id,
        access_level: accessLevels[division.id] ?? 'no_access',
      }));

      if (accessRows.length > 0) {
        const { error: upsertError } = await supabase
          .from('album_folder_division_access')
          .upsert(accessRows, {
            onConflict: 'folder_id,division_id',
          });

        if (upsertError) throw upsertError;
      }

      const { error: updateError } = await supabase
        .from('album_folders')
        .update({ access_control_enabled: true })
        .eq('id', accessFolder.id)
        .eq('organization_id', organizationId);

      if (updateError) throw updateError;

      setFolderAccess((current) => {
        const otherRows = current.filter(
          (entry) => entry.folder_id !== accessFolder.id,
        );

        return [
          ...otherRows,
          ...accessRows,
        ] as FolderDivisionAccess[];
      });

      setFolders((current) =>
        current.map((folder) =>
          folder.id === accessFolder.id
            ? { ...folder, access_control_enabled: true }
            : folder,
        ),
      );

      setSelectedFolder((current) =>
        current?.id === accessFolder.id
          ? { ...current, access_control_enabled: true }
          : current,
      );

      setAccessFolder((current) =>
        current?.id === accessFolder.id
          ? { ...current, access_control_enabled: true }
          : current,
      );

      setAccessModalVisible(false);

      showMessage(
        'Access updated',
        `Division access for "${accessFolder.name}" has been saved.`,
      );

      await loadAlbum();
    } catch (error) {
      showMessage(
        'Could not save access settings',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setSavingAccess(false);
    }
  };

  const openRenameFolder = (folder: AlbumFolder) => {
    if (!canRenameFolder(folder)) {
      showMessage('Permission denied', 'You cannot rename this folder.');
      return;
    }

    setRenamingFolder(folder);
    setRenameFolderName(folder.name);
    setRenameModalVisible(true);
  };

  const renameFolder = async () => {
    const trimmedName = renameFolderName.trim();

    if (!renamingFolder) return;

    if (!trimmedName) {
      showMessage('Folder name required', 'Enter a new folder name.');
      return;
    }

    if (!canRenameFolder(renamingFolder)) {
      showMessage('Permission denied', 'You cannot rename this folder.');
      return;
    }

    setSavingRename(true);

    try {
      const { error } = await supabase
        .from('album_folders')
        .update({ name: trimmedName })
        .eq('id', renamingFolder.id)
        .eq('organization_id', organizationId);

      if (error) throw error;

      setFolders((current) =>
        current.map((folder) =>
          folder.id === renamingFolder.id
            ? { ...folder, name: trimmedName }
            : folder,
        ),
      );

      setSelectedFolder((current) =>
        current?.id === renamingFolder.id
          ? { ...current, name: trimmedName }
          : current,
      );

      setRenameModalVisible(false);
      setRenamingFolder(null);
      setRenameFolderName('');

      showMessage('Folder renamed', `Folder name changed to ${trimmedName}.`);
    } catch (error) {
      showMessage(
        'Could not rename folder',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setSavingRename(false);
    }
  };

  const downloadMedia = async (item: AlbumMedia) => {
    if (!item.signedUrl) {
      showMessage(
        'Download unavailable',
        'The media URL is not available. Please reload the album.',
      );
      return;
    }

    setDownloading(true);

    try {
      if (Platform.OS === 'web') {
        const response = await fetch(item.signedUrl);

        if (!response.ok) {
          throw new Error('Could not download the media file.');
        }

        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');

        anchor.href = objectUrl;
        anchor.download = item.file_name;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);

        URL.revokeObjectURL(objectUrl);
      } else {
        const directory = FileSystem.cacheDirectory;

        if (!directory) {
          throw new Error('A local download directory is not available.');
        }

        const safeFileName = item.file_name.replace(/[^\w.-]/g, '_');
        const localUri = `${directory}${Date.now()}-${safeFileName}`;

        const downloadResult = await FileSystem.downloadAsync(
          item.signedUrl,
          localUri,
        );

        if (downloadResult.status < 200 || downloadResult.status >= 300) {
          throw new Error('Could not download the media file.');
        }

        const sharingAvailable = await Sharing.isAvailableAsync();

        if (!sharingAvailable) {
          showMessage(
            'Download complete',
            `The media file was downloaded to: ${downloadResult.uri}`,
          );
          return;
        }

        await Sharing.shareAsync(downloadResult.uri, {
          mimeType:
            item.mime_type ||
            (item.media_type === 'video' ? 'video/mp4' : 'image/jpeg'),
          dialogTitle:
            item.media_type === 'video'
              ? 'Save or share video'
              : 'Save or share photo',
          UTI: item.media_type === 'video' ? 'public.movie' : 'public.image',
        });
      }
    } catch (error) {
      showMessage(
        'Download failed',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setDownloading(false);
    }
  };

  const uploadMedia = async (
    folder: AlbumFolder,
    mediaType: 'image' | 'video',
  ) => {
    if (!canUploadToFolder(folder)) {
      showMessage(
        'Upload not permitted',
        'You do not have permission to upload to this folder.',
      );
      return;
    }

    try {
      if (Platform.OS !== 'web') {
        const permission =
          await ImagePicker.requestMediaLibraryPermissionsAsync();

        if (!permission.granted) {
          showMessage(
            'Permission required',
            'Allow access to your photo library to upload media.',
          );
          return;
        }
      }

      const pickerResult = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: mediaType === 'image' ? ['images'] : ['videos'],
        allowsMultipleSelection: false,
        quality: 0.85,
      });

      if (pickerResult.canceled || !pickerResult.assets?.length) return;

      const asset = pickerResult.assets[0];
      const originalName = asset.fileName?.trim() || `album-${Date.now()}`;

      const extension = originalName.includes('.')
        ? originalName.split('.').pop()?.toLowerCase() ||
          (mediaType === 'image' ? 'jpg' : 'mp4')
        : mediaType === 'image'
          ? 'jpg'
          : 'mp4';

      const mimeType =
        asset.mimeType ||
        (mediaType === 'image' ? 'image/jpeg' : 'video/mp4');

      const safeName = originalName
        .replace(/\.[^/.]+$/, '')
        .replace(/[^a-zA-Z0-9-_]/g, '-')
        .slice(0, 60);

      const uniqueName = `${Date.now()}-${safeName}.${extension}`;
      const filePath = `${organizationId}/${folder.id}/${uniqueName}`;

      setUploading(true);

      let uploadedPath: string | null = null;

      try {
        const { data: userData, error: userError } =
          await supabase.auth.getUser();

        if (userError || !userData.user) {
          throw new Error(userError?.message ?? 'Please sign in again.');
        }

        const fileBody = await readAlbumFile(asset.uri, asset.file);

        const { error: uploadError } = await supabase.storage
          .from(BUCKET_NAME)
          .upload(filePath, fileBody.body, {
            contentType: mimeType,
            upsert: false,
          });

        if (uploadError) throw uploadError;

        uploadedPath = filePath;

        const { error: insertError } = await supabase
          .from('album_media')
          .insert({
            organization_id: organizationId,
            folder_id: folder.id,
            uploaded_by: userData.user.id,
            file_name: originalName,
            file_path: filePath,
            media_type: mediaType,
            mime_type: mimeType,
            file_size: asset.fileSize ?? fileBody.size,
          });

        if (insertError) throw insertError;

        await loadFolderMedia(folder);

        showToast(
          'success',
          'Upload successful',
          `${originalName} has been added to the album.`,
        );
      } catch (error) {
        if (uploadedPath) {
          const { error: cleanupError } = await supabase.storage
            .from(BUCKET_NAME)
            .remove([uploadedPath]);

          if (cleanupError) {
            console.error(
              'Could not remove incomplete upload:',
              cleanupError.message,
            );
          }
        }

        throw error;
      } finally {
        setUploading(false);
      }
    } catch (error) {
      console.error('Album upload error:', error);

      showToast(
        'error',
        'Upload failed',
        error instanceof Error ? error.message : 'Please try again.',
      );
    }
  };

  const deleteMedia = (item: AlbumMedia) => {
    if (!canDeleteMedia(item)) {
      showToast('error', 'Could not delete media', 'You cannot delete this media.');
      return;
    }

    confirmAction(
      'Delete media?',
      `Are you sure you want to delete "${item.file_name}" from this album? This cannot be undone.`,
      () => {
        void (async () => {
          setDeletingId(item.id);

          try {
            const { data, error: rowError } = await supabase
              .from('album_media')
              .delete()
              .eq('id', item.id)
              .eq('organization_id', organizationId)
              .select('id')
              .maybeSingle();

            if (rowError) throw rowError;
            if (!data) {
              throw new Error('You may not have permission to delete this media.');
            }

            const { error: storageError } = await supabase.storage
              .from(BUCKET_NAME)
              .remove([item.file_path]);

            setMedia((current) =>
              current.filter((entry) => entry.id !== item.id),
            );

            if (selectedMedia?.id === item.id) {
              setSelectedMedia(null);
            }

            if (storageError) {
              showToast(
                'error',
                'Media deleted with an issue',
                `The media record was deleted, but its storage file could not be removed: ${storageError.message}`,
              );
            } else {
              showToast('success', 'Media deleted', 'The media was deleted successfully.');
            }
          } catch (error) {
            showToast(
              'error',
              'Could not delete media',
              error instanceof Error ? error.message : 'Please try again.',
            );
          } finally {
            setDeletingId(null);
          }
        })();
      },
      'Delete',
    );
  };

  const deleteFolder = (folder: AlbumFolder) => {
    if (!canDeleteFolder(folder)) {
      showToast('error', 'Could not delete folder', 'You cannot delete this folder.');
      return;
    }

    confirmAction(
      'Delete folder?',
      `Are you sure you want to delete "${folder.name}" and all its media? This cannot be undone.`,
      () => {
        void (async () => {
          setDeletingId(folder.id);

          try {
            const { data: folderMedia, error: mediaError } = await supabase
              .from('album_media')
              .select('file_path')
              .eq('organization_id', organizationId)
              .eq('folder_id', folder.id);

            if (mediaError) throw mediaError;

            const paths = (folderMedia ?? [])
              .map((item) => item.file_path)
              .filter(Boolean);

            if (paths.length) {
              const { error: storageError } = await supabase.storage
                .from(BUCKET_NAME)
                .remove(paths);

              if (storageError) throw storageError;
            }

            const { data, error: folderError } = await supabase
              .from('album_folders')
              .delete()
              .eq('id', folder.id)
              .eq('organization_id', organizationId)
              .select('id')
              .maybeSingle();

            if (folderError) throw folderError;
            if (!data) {
              throw new Error('You may not have permission to delete this folder.');
            }

            if (selectedFolder?.id === folder.id) {
              setSelectedFolder(null);
              setMedia([]);
            }

            setFolders((current) =>
              current.filter((entry) => entry.id !== folder.id),
            );

            setFolderAccess((current) =>
              current.filter((entry) => entry.folder_id !== folder.id),
            );

            showToast('success', 'Folder deleted', 'The folder and its media were deleted successfully.');
          } catch (error) {
            showToast(
              'error',
              'Could not delete folder',
              error instanceof Error ? error.message : 'Please try again.',
            );
          } finally {
            setDeletingId(null);
          }
        })();
      },
      'Delete',
    );
  };

  const formatFileSize = (size: number | null) => {
    if (!size) return 'Unknown size';
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  };

  const getAccessLabel = (level: AccessLevel) => {
    switch (level) {
      case 'can_edit':
        return 'Can Edit';
      case 'view_only':
        return 'View Only';
      default:
        return 'No Access';
    }
  };

  const renderFolder = ({ item }: { item: AlbumFolder }) => {
    const canUpload = canUploadToFolder(item);
    const canDelete = canDeleteFolder(item);
    const canRename = canRenameFolder(item);
    const accessLevel = getFolderAccessLevel(item);

    return (
      <Pressable
        style={styles.folderCard}
        onPress={() => {
          if (!canViewFolder(item)) {
            showMessage(
              'Access restricted',
              'You do not have permission to open this folder.',
            );
            return;
          }

          setMediaFilter('all');
          setSelectedFolder(item);
        }}
      >
        <View style={styles.folderIcon}>
          <Text style={styles.folderIconText}>▣</Text>
        </View>

        <View style={styles.folderInfo}>
          <Text style={styles.folderName}>{item.name}</Text>
          <Text style={styles.folderSubtitle}>{item.divisionName}</Text>

          {!isExecutive && (
            <Text style={styles.permissionText}>
              {getAccessLabel(accessLevel)}
            </Text>
          )}

          {isExecutive && !item.access_control_enabled && (
            <Text style={styles.legacyAccessText}>
              Legacy access settings
            </Text>
          )}
        </View>

        {isExecutive && (
          <Pressable
            style={styles.accessButton}
            onPress={() => openAccessSettings(item)}
            hitSlop={8}
          >
            <Text style={styles.accessButtonText}>Access</Text>
          </Pressable>
        )}

        {canRename && (
          <Pressable
            style={styles.deleteButton}
            onPress={() => openRenameFolder(item)}
            hitSlop={8}
          >
            <Text style={styles.renameButtonText}>Rename</Text>
          </Pressable>
        )}

        {canDelete && (
          <Pressable
            style={styles.deleteButton}
            disabled={deletingId === item.id}
            onPress={() => deleteFolder(item)}
            hitSlop={8}
          >
            {deletingId === item.id ? (
              <ActivityIndicator size="small" color={colors.error500} />
            ) : (
              <Text style={styles.deleteButtonText}>Delete</Text>
            )}
          </Pressable>
        )}
      </Pressable>
    );
  };

  const renderMedia = ({ item }: { item: AlbumMedia }) => {
    const canDelete = canDeleteMedia(item);

    return (
      <View style={styles.mediaCard}>
        <Pressable
          style={styles.mediaOpenButton}
          onPress={() => setSelectedMedia(item)}
        >
          {item.media_type === 'image' && item.signedUrl ? (
            <Image
              source={{ uri: item.signedUrl }}
              style={styles.mediaPreview}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.videoPreview}>
              <Text style={styles.videoIcon}>▶</Text>
              <Text style={styles.videoLabel}>VIDEO</Text>
            </View>
          )}
        </Pressable>

        <View style={styles.mediaInfo}>
          <Text style={styles.mediaName} numberOfLines={2}>
            {item.file_name}
          </Text>
          <Text style={styles.mediaMeta}>
            {item.media_type.toUpperCase()} · {formatFileSize(item.file_size)}
          </Text>
        </View>

        {canDelete && (
          <Pressable
            style={styles.mediaDeleteButton}
            disabled={deletingId === item.id}
            onPress={() => deleteMedia(item)}
          >
            {deletingId === item.id ? (
              <ActivityIndicator size="small" color={colors.error500} />
            ) : (
              <Text style={styles.mediaDeleteText}>Delete</Text>
            )}
          </Pressable>
        )}
      </View>
    );
  };

  const accessModal = (
    <Modal
      visible={accessModalVisible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!savingAccess) setAccessModalVisible(false);
      }}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>Manage Division Access</Text>
          <Text style={styles.modalSubtitle}>
            {accessFolder
              ? `Choose which Divisions can access "${accessFolder.name}".`
              : 'Configure access for each Division.'}
          </Text>

          <ScrollView
            style={styles.accessDivisionList}
            showsVerticalScrollIndicator
          >
            {divisions.map((division) => (
              <View key={division.id} style={styles.accessDivisionCard}>
                <Text style={styles.accessDivisionName}>
                  {division.name}
                </Text>

                <View style={styles.accessOptions}>
                  {ACCESS_OPTIONS.map((option) => {
                    const isSelected =
                      (accessLevels[division.id] ?? 'no_access') ===
                      option.value;

                    return (
                      <Pressable
                        key={option.value}
                        style={[
                          styles.accessOption,
                          isSelected && styles.accessOptionSelected,
                        ]}
                        disabled={savingAccess}
                        onPress={() =>
                          updateAccessLevel(division.id, option.value)
                        }
                      >
                        <View style={styles.accessOptionHeader}>
                          <Text
                            style={[
                              styles.accessOptionLabel,
                              isSelected &&
                                styles.accessOptionLabelSelected,
                            ]}
                          >
                            {option.label}
                          </Text>

                          {isSelected && (
                            <Text style={styles.selectedMark}>✓</Text>
                          )}
                        </View>

                        <Text style={styles.accessOptionDescription}>
                          {option.description}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}

            {divisions.length === 0 && (
              <Text style={styles.emptyAccessText}>
                There are no Divisions in this organization.
              </Text>
            )}
          </ScrollView>

          <View style={styles.modalActions}>
            <Pressable
              style={styles.cancelButton}
              onPress={() => setAccessModalVisible(false)}
              disabled={savingAccess}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </Pressable>

            <Pressable
              style={styles.primaryButton}
              onPress={() => void saveAccessSettings()}
              disabled={savingAccess}
            >
              {savingAccess ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <Text style={styles.primaryButtonText}>Save Access</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );

  if (selectedFolder) {
    const canUpload = canUploadToFolder(selectedFolder);
    const accessLevel = getFolderAccessLevel(selectedFolder);

    return (
      <View style={styles.root}>
        <View style={styles.header}>
          <Pressable
            onPress={() => setSelectedFolder(null)}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Svg width={20} height={20} viewBox="0 0 24 24">
              <Path
                d="M15 18L9 12L15 6"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </Pressable>

          <View style={styles.headerTextContainer}>
            <Text style={styles.headerTitle}>{selectedFolder.name}</Text>
            <Text style={styles.headerSubtitle}>
              {selectedFolder.divisionName}
            </Text>
          </View>

          {isExecutive && (
            <Pressable
              style={styles.accessButton}
              onPress={() => openAccessSettings(selectedFolder)}
            >
              <Text style={styles.accessButtonText}>Access</Text>
            </Pressable>
          )}
        </View>

        {!isExecutive && (
          <View style={styles.accessInfo}>
            <Text style={styles.accessInfoText}>
              Folder permission: {getAccessLabel(accessLevel)}
            </Text>
          </View>
        )}

        {canUpload && (
          <View style={styles.uploadActions}>
            <Pressable
              style={styles.primaryButton}
              disabled={uploading}
              onPress={() => void uploadMedia(selectedFolder, 'image')}
            >
              <Text style={styles.primaryButtonText}>+ Add Photo</Text>
            </Pressable>

            <Pressable
              style={styles.secondaryButton}
              disabled={uploading}
              onPress={() => void uploadMedia(selectedFolder, 'video')}
            >
              <Text style={styles.secondaryButtonText}>+ Add Video</Text>
            </Pressable>
          </View>
        )}

        {uploading && (
          <View style={styles.loadingInline}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.loadingText}>Uploading media...</Text>
          </View>
        )}

        <View style={styles.filterTabs}>
          {([
            { key: 'all', label: `All (${media.length})` },
            {
              key: 'image',
              label: `Photos (${media.filter((item) => item.media_type === 'image').length})`,
            },
            {
              key: 'video',
              label: `Videos (${media.filter((item) => item.media_type === 'video').length})`,
            },
          ] as const).map((tab) => (
            <Pressable
              key={tab.key}
              onPress={() => setMediaFilter(tab.key)}
              style={[
                styles.filterTab,
                mediaFilter === tab.key && styles.filterTabActive,
              ]}
            >
              <Text
                style={[
                  styles.filterTabText,
                  mediaFilter === tab.key && styles.filterTabTextActive,
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {loading ? (
          <View style={styles.centerContent}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <FlatList
            data={filteredMedia}
            keyExtractor={(item) => item.id}
            renderItem={renderMedia}
            contentContainerStyle={styles.mediaList}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Text style={styles.emptyTitle}>
                  {media.length === 0 ? 'No media yet' : 'No matching media'}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {media.length === 0
                    ? 'Photos and videos uploaded to this folder will appear here.'
                    : 'There are no items in this category yet.'}
                </Text>
              </View>
            }
          />
        )}

        <Modal
          visible={selectedMedia !== null}
          transparent
          animationType="fade"
          onRequestClose={() => {
            videoPlayer.pause();
            setSelectedMedia(null);
          }}
        >
          <View style={styles.previewOverlay}>
            <View style={styles.previewHeader}>
              <Text style={styles.previewTitle} numberOfLines={1}>
                {selectedMedia?.file_name ?? 'Media preview'}
              </Text>

              <Pressable
                style={styles.previewCloseButton}
                onPress={() => {
                  videoPlayer.pause();
                  setSelectedMedia(null);
                }}
              >
                <Text style={styles.previewCloseText}>×</Text>
              </Pressable>
            </View>

            <View
              style={styles.previewImageContainer}
              {...previewPanResponder.panHandlers}
            >
              {selectedMedia?.signedUrl &&
                selectedMedia.media_type === 'image' && (
                  <Image
                    source={{ uri: selectedMedia.signedUrl }}
                    style={styles.previewImage}
                    resizeMode="contain"
                  />
                )}

              {selectedMedia?.signedUrl &&
                selectedMedia.media_type === 'video' && (
                  <VideoView
                    player={videoPlayer}
                    style={styles.previewVideo}
                    contentFit="contain"
                    nativeControls
                    allowsPictureInPicture
                  />
                )}
            </View>

            <View style={styles.previewNavigation}>
              <Pressable
                style={[
                  styles.previewNavButton,
                  filteredMedia.length < 2 &&
                    styles.previewNavButtonDisabled,
                ]}
                onPress={() => navigatePreview(-1)}
                disabled={filteredMedia.length < 2}
              >
                <Text style={styles.previewNavText}>‹ Previous</Text>
              </Pressable>

              <Text style={styles.previewCounter}>
                {selectedMedia
                  ? `${
                      filteredMedia.findIndex(
                        (item) => item.id === selectedMedia.id,
                      ) + 1
                    } / ${filteredMedia.length}`
                  : ''}
              </Text>

              <Pressable
                style={[
                  styles.previewNavButton,
                  filteredMedia.length < 2 &&
                    styles.previewNavButtonDisabled,
                ]}
                onPress={() => navigatePreview(1)}
                disabled={filteredMedia.length < 2}
              >
                <Text style={styles.previewNavText}>Next ›</Text>
              </Pressable>
            </View>

            <View style={styles.previewActions}>
              <Pressable
                style={styles.previewDownloadButton}
                disabled={downloading || !selectedMedia}
                onPress={() => {
                  if (selectedMedia) {
                    void downloadMedia(selectedMedia);
                  }
                }}
              >
                {downloading ? (
                  <ActivityIndicator color={colors.surface} />
                ) : (
                  <Text style={styles.previewDownloadText}>↓ Download</Text>
                )}
              </Pressable>

              <Pressable
                style={styles.previewCancelButton}
                onPress={() => {
                  videoPlayer.pause();
                  setSelectedMedia(null);
                }}
                disabled={downloading}
              >
                <Text style={styles.previewCancelText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
        {accessModal}
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Svg width={20} height={20} viewBox="0 0 24 24">
            <Path
              d="M15 18L9 12L15 6"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Pressable>

        <View style={styles.headerTextContainer}>
          <Text style={styles.headerTitle}>Album</Text>
          <Text style={styles.headerSubtitle}>
            Organization photos and videos
          </Text>
        </View>

        {canCreateFolder && (
          <Pressable style={styles.createButton} onPress={openCreateFolder}>
            <Text style={styles.createButtonText}>+ Folder</Text>
          </Pressable>
        )}
      </View>

      {loading ? (
        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={folders}
          keyExtractor={(item) => item.id}
          renderItem={renderFolder}
          contentContainerStyle={styles.folderList}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>No folders yet</Text>
              <Text style={styles.emptySubtitle}>
                {canCreateFolder
                  ? 'Create a folder to start organizing photos and videos.'
                  : 'There are no album folders available to you in this organization.'}
              </Text>
            </View>
          }
          refreshing={loading}
          onRefresh={() => void loadAlbum()}
        />
      )}

      <Modal
        visible={folderModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFolderModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Create folder</Text>
            <Text style={styles.modalSubtitle}>
              Add a folder to organize organization media.
            </Text>

            <TextInput
              value={folderName}
              onChangeText={setFolderName}
              placeholder="Folder name"
              placeholderTextColor={colors.muted}
              style={styles.folderInput}
              maxLength={60}
            />

            {isExecutive && (
              <>
                <Text style={styles.fieldLabel}>Folder location</Text>

                <ScrollView style={styles.divisionOptions}>
                  <Pressable
                    style={[
                      styles.divisionOption,
                      selectedDivisionId === null &&
                        styles.divisionOptionSelected,
                    ]}
                    onPress={() => setSelectedDivisionId(null)}
                  >
                    <Text style={styles.divisionOptionText}>
                      General organization
                    </Text>
                    {selectedDivisionId === null && (
                      <Text style={styles.selectedMark}>✓</Text>
                    )}
                  </Pressable>

                  {divisions.map((division) => (
                    <Pressable
                      key={division.id}
                      style={[
                        styles.divisionOption,
                        selectedDivisionId === division.id &&
                          styles.divisionOptionSelected,
                      ]}
                      onPress={() => setSelectedDivisionId(division.id)}
                    >
                      <Text style={styles.divisionOptionText}>
                        {division.name}
                      </Text>
                      {selectedDivisionId === division.id && (
                        <Text style={styles.selectedMark}>✓</Text>
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            )}

            {isCoordinator && (
              <View style={styles.fixedDivision}>
                <Text style={styles.fieldLabel}>Folder location</Text>
                <Text style={styles.fixedDivisionText}>
                  {divisions.find((item) => item.id === divisionId)?.name ??
                    'Your assigned division'}
                </Text>
              </View>
            )}

            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelButton}
                onPress={() => setFolderModalVisible(false)}
                disabled={savingFolder}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </Pressable>

              <Pressable
                style={styles.primaryButton}
                onPress={() => void createFolder()}
                disabled={savingFolder}
              >
                {savingFolder ? (
                  <ActivityIndicator color={colors.surface} />
                ) : (
                  <Text style={styles.primaryButtonText}>Create</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {accessModal}

      <Modal
        visible={renameModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRenameModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Rename folder</Text>
            <Text style={styles.modalSubtitle}>
              Enter a new name for this folder.
            </Text>

            <TextInput
              value={renameFolderName}
              onChangeText={setRenameFolderName}
              placeholder="New folder name"
              placeholderTextColor={colors.muted}
              style={styles.folderInput}
              maxLength={60}
              autoFocus
            />

            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelButton}
                onPress={() => setRenameModalVisible(false)}
                disabled={savingRename}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </Pressable>

              <Pressable
                style={styles.primaryButton}
                onPress={() => void renameFolder()}
                disabled={savingRename}
              >
                {savingRename ? (
                  <ActivityIndicator color={colors.surface} />
                ) : (
                  <Text style={styles.primaryButtonText}>Save</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 18,
      paddingTop: 18,
      paddingBottom: 16,
      backgroundColor: colors.primaryDark,
    },
    backButton: {
      width: 40,
      height: 40,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.14)',
      marginRight: 12,
    },
    headerTextContainer: {
      flex: 1,
    },
    headerTitle: {
      fontSize: 19,
      fontWeight: '800',
      color: '#FFFFFF',
    },
    headerSubtitle: {
      marginTop: 3,
      fontSize: 11,
      color: 'rgba(255,255,255,0.72)',
    },
    createButton: {
      paddingHorizontal: 13,
      paddingVertical: 10,
      borderRadius: 11,
      backgroundColor: colors.primary,
    },
    createButtonText: {
      color: colors.surface,
      fontSize: 12,
      fontWeight: '800',
    },
    folderList: {
      padding: 18,
      paddingBottom: 40,
      flexGrow: 1,
    },
    folderCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 14,
      marginBottom: 11,
      borderRadius: 15,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    folderIcon: {
      width: 45,
      height: 45,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primarySoft,
      marginRight: 12,
    },
    folderIconText: {
      color: colors.primary,
      fontSize: 23,
      fontWeight: '800',
    },
    folderInfo: {
      flex: 1,
    },
    folderName: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '800',
    },
    folderSubtitle: {
      color: colors.muted,
      fontSize: 11,
      marginTop: 4,
    },
    permissionText: {
      color: colors.success500,
      fontSize: 10,
      fontWeight: '700',
      marginTop: 5,
    },
    legacyAccessText: {
      color: colors.muted,
      fontSize: 10,
      fontWeight: '600',
      marginTop: 5,
    },
    accessButton: {
      paddingHorizontal: 9,
      paddingVertical: 7,
      borderRadius: 8,
      backgroundColor: colors.primarySoft,
      marginLeft: 4,
    },
    accessButtonText: {
      color: colors.primary,
      fontSize: 11,
      fontWeight: '800',
    },
    deleteButton: {
      paddingHorizontal: 9,
      paddingVertical: 7,
    },
    deleteButtonText: {
      color: colors.error500,
      fontSize: 11,
      fontWeight: '700',
    },
    renameButtonText: {
      color: colors.primary,
      fontSize: 11,
      fontWeight: '700',
    },
    accessInfo: {
      paddingHorizontal: 18,
      paddingVertical: 9,
      backgroundColor: colors.primarySoft,
    },
    accessInfoText: {
      color: colors.primary,
      fontSize: 11,
      fontWeight: '700',
    },
    uploadActions: {
      flexDirection: 'row',
      paddingHorizontal: 18,
      paddingVertical: 14,
      gap: 10,
    },
    primaryButton: {
      minHeight: 42,
      paddingHorizontal: 16,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primary,
    },
    primaryButtonText: {
      color: colors.surface,
      fontSize: 12,
      fontWeight: '800',
    },
    secondaryButton: {
      minHeight: 42,
      paddingHorizontal: 16,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primarySoft,
    },
    secondaryButtonText: {
      color: colors.primary,
      fontSize: 12,
      fontWeight: '800',
    },
    loadingInline: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 8,
      gap: 8,
    },
    loadingText: {
      fontSize: 11,
      color: colors.muted,
    },
    centerContent: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    filterTabs: {
      flexDirection: 'row',
      paddingHorizontal: 18,
      paddingBottom: 12,
      gap: 8,
    },
    filterTab: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    filterTabActive: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primary,
    },
    filterTabText: {
      color: colors.muted,
      fontSize: 11,
      fontWeight: '700',
    },
    filterTabTextActive: {
      color: colors.primary,
    },
    mediaList: {
      paddingHorizontal: 18,
      paddingBottom: 40,
      flexGrow: 1,
    },
    mediaOpenButton: {
      flex: 1,
      width: '100%',
      overflow: 'hidden',
      borderTopLeftRadius: 14,
      borderTopRightRadius: 14,
    },
    mediaCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 10,
      marginBottom: 10,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    mediaPreview: {
      width: 76,
      height: 76,
      borderRadius: 10,
      backgroundColor: colors.surfaceSubtle,
    },
    videoPreview: {
      width: 76,
      height: 76,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primarySoft,
    },
    videoIcon: {
      color: colors.primary,
      fontSize: 22,
      fontWeight: '800',
    },
    videoLabel: {
      color: colors.primary,
      fontSize: 9,
      fontWeight: '800',
      marginTop: 3,
    },
    mediaInfo: {
      flex: 1,
      paddingHorizontal: 11,
    },
    mediaName: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '700',
    },
    mediaMeta: {
      color: colors.muted,
      fontSize: 10,
      marginTop: 6,
    },
    mediaDeleteButton: {
      padding: 7,
    },
    mediaDeleteText: {
      color: colors.error500,
      fontSize: 10,
      fontWeight: '700',
    },
    emptyState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 28,
      paddingVertical: 60,
    },
    emptyTitle: {
      color: colors.text,
      fontSize: 16,
      fontWeight: '800',
      textAlign: 'center',
    },
    emptySubtitle: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 18,
      textAlign: 'center',
      marginTop: 8,
    },
    modalOverlay: {
      flex: 1,
      justifyContent: 'center',
      padding: 22,
      backgroundColor: 'rgba(0,0,0,0.45)',
    },
    modalCard: {
      maxHeight: '85%',
      padding: 20,
      borderRadius: 18,
      backgroundColor: colors.surface,
    },
    modalTitle: {
      color: colors.text,
      fontSize: 18,
      fontWeight: '800',
    },
    modalSubtitle: {
      color: colors.muted,
      fontSize: 11,
      lineHeight: 17,
      marginTop: 5,
      marginBottom: 16,
    },
    folderInput: {
      minHeight: 46,
      paddingHorizontal: 13,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 11,
      color: colors.text,
      backgroundColor: colors.background,
      fontSize: 13,
    },
    fieldLabel: {
      color: colors.text,
      fontSize: 11,
      fontWeight: '800',
      marginTop: 16,
      marginBottom: 8,
    },
    divisionOptions: {
      maxHeight: 170,
    },
    divisionOption: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: 12,
      borderRadius: 9,
      marginBottom: 6,
      backgroundColor: colors.background,
    },
    divisionOptionSelected: {
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    divisionOptionText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '600',
    },
    selectedMark: {
      color: colors.primary,
      fontWeight: '900',
    },
    fixedDivision: {
      marginTop: 4,
    },
    fixedDivisionText: {
      padding: 12,
      borderRadius: 9,
      backgroundColor: colors.primarySoft,
      color: colors.primary,
      fontSize: 12,
      fontWeight: '700',
    },
    accessDivisionList: {
      maxHeight: 430,
    },
    accessDivisionCard: {
      padding: 12,
      marginBottom: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    accessDivisionName: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '800',
      marginBottom: 10,
    },
    accessOptions: {
      gap: 7,
    },
    accessOption: {
      padding: 10,
      borderRadius: 9,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    accessOptionSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    accessOptionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    accessOptionLabel: {
      color: colors.text,
      fontSize: 11,
      fontWeight: '800',
    },
    accessOptionLabelSelected: {
      color: colors.primary,
    },
    accessOptionDescription: {
      color: colors.muted,
      fontSize: 10,
      lineHeight: 15,
      marginTop: 4,
    },
    emptyAccessText: {
      color: colors.muted,
      fontSize: 12,
      textAlign: 'center',
      paddingVertical: 24,
    },
    modalActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
      gap: 10,
      marginTop: 22,
    },
    cancelButton: {
      minHeight: 42,
      paddingHorizontal: 15,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
    },
    cancelButtonText: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '700',
    },
    previewOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.94)',
      paddingHorizontal: 18,
      paddingTop: Platform.OS === 'web' ? 24 : 48,
      paddingBottom: 28,
    },
    previewHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 44,
    },
    previewTitle: {
      flex: 1,
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '700',
      marginRight: 12,
    },
    previewCloseButton: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.15)',
    },
    previewCloseText: {
      color: '#FFFFFF',
      fontSize: 28,
      lineHeight: 30,
    },
    previewImageContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 18,
    },
    previewImage: {
      width: '100%',
      height: '100%',
    },
    previewVideo: {
      width: '100%',
      height: '100%',
      maxWidth: 1100,
    },
    previewNavigation: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 8,
    },
    previewNavButton: {
      minWidth: 92,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 10,
      alignItems: 'center',
      backgroundColor: 'rgba(255,255,255,0.15)',
    },
    previewNavButtonDisabled: {
      opacity: 0.35,
    },
    previewNavText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },
    previewCounter: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },
    previewActions: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 12,
      paddingTop: 12,
    },
    previewDownloadButton: {
      minWidth: 150,
      minHeight: 46,
      paddingHorizontal: 20,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primary,
    },
    previewDownloadText: {
      color: colors.surface,
      fontSize: 13,
      fontWeight: '800',
    },
    previewCancelButton: {
      minWidth: 90,
      minHeight: 46,
      paddingHorizontal: 18,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.15)',
    },
    previewCancelText: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '700',
    },
  });