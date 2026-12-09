
export type OrgStatus = 'Active' | 'Inactive';

export interface OrganizationItem {
  id: string;
  name: string;
  divisionId: string | null;
  roleTitle: string;
  role: 'Executive' | 'Coordinator' | 'Participant';
  memberCount: number;
  status: OrgStatus;
  letter: string;
  avatarBg: string;
  avatarTextColor: string;
  badgeBg: string;
  badgeTextColor: string;
  badgeBorderColor?: string;
  logoUrl?: string | null;
}

export interface CreateOrgFormData {
  name: string;
  description: string;
  divisions: string[];
  logo?: {
    uri: string;
    mimeType: string;
    fileName: string;
    file?: Blob;
  } | null;
}
