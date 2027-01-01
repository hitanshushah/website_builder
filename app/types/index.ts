// types/index.ts
export interface User {
  id: number;
  username: string;
  email: string;
  premium_plan_id: number;
  created_at?: Date;
  updated_at?: Date;
  is_lifetime_plan?: boolean;
  is_super_admin?: boolean;
}

export interface Profile {
  id: number;
  user_id: number;
  name: string;
  street?: string;
  phone_number?: string;
  secondary_email?: string;
  introduction?: string;
  hide_phone_on_website?: boolean;
  hide_secondary_email_on_website?: boolean;
  hide_introduction_on_website?: boolean;
  override_email?: boolean;
  website_url?: string;
  personal_website_url?: string;
  share_website?: boolean;
  share_personal_website?: boolean;
  domain_verified?: boolean;
  domain_key?: string;
  domain_value?: string;
  created_at?: Date;
  updated_at?: Date;
}

export interface ProjectLink {
  title: string;
  url: string;
  type: string;
}

export interface ProjectAsset {
  id: number;
  display_name: string;
  filename: string;
  path: string;
  url: string;
  type: string;
  asset_type: {
    key: string;
    name: string;
  };
}

export interface ProjectSettings {
  id: number;
  project_id: number;
  user_id: number;
  [key: string]: any;
}

export interface Project {
  id: number;
  key: string;
  name: string;
  description?: string;
  start_date?: string;
  end_date?: string;
  is_public: boolean;
  hide_on_website?: boolean;
  sorting_order?: number;
  created_at: string;
  updated_at: string;
  category?: string;
  status?: string;
  settings?: ProjectSettings;
  links: ProjectLink[];
  assets: ProjectAsset[];
  technologies: string[];
  tags?: string[];
}

export interface UserProfile {
  user_id: number;
  username: string;
  email: string;
  profile_id?: number;
  name?: string;
  designation?: string;
  bio?: string;
  street?: string;
  city?: string;
  province?: string;
  country?: string;
  phone_number?: string;
  secondary_email?: string;
  introduction?: string;
  hide_phone_on_website?: boolean;
  hide_secondary_email_on_website?: boolean;
  hide_introduction_on_website?: boolean;
  override_email?: boolean;
  public_url?: string;
  share_profile?: boolean;
  website_url?: string;
  personal_website_url?: string;
  share_website?: boolean;
  share_personal_website?: boolean;
  domain_verified?: boolean;
  domain_key?: string;
  domain_value?: string;
  projects_board_url?: string;
  profile_photo_url?: string;
  links: ProjectLink[];
  documents: ProjectAsset[];
}

export interface Category {
  id: number;
  name: string;
  key: string;
}

export interface Status {
  id: number;
  name: string;
  key: string;
}

export interface ProjectLinkInput {
  title: string
  url: string
}

export interface ProjectAssetInput {
  url: string
  display_name: string
  size: number
  mime_type: string
  type: string // asset type key: images | videos | documents | others
}

export interface PreviewSettingsInput {
  showDescription: boolean
  showCategory: boolean
  showStatus: boolean
  showDates: boolean
  showTags: boolean
  showTechnologies: boolean
  showLinks: boolean
  showAssets: boolean
}

export interface ProjectInput {
  userId: number
  name: string
  description?: string
  categoryName?: string
  startDate?: string | null
  endDate?: string | null
  statusKey?: string | null
  tags: string[]
  technologies: string[]
  links: ProjectLinkInput[]
  assets: ProjectAssetInput[]
  settings: PreviewSettingsInput
}

export interface ProfileUpdateInput {
  profileId: number
  name?: string
  designation?: string
  bio?: string
  street?: string
  city?: string
  province?: string
  country?: string
  photoUrl?: string
  links: ProjectLinkInput[]
  documents: ProjectAssetInput[]
}

export interface Certification {
  id: number;
  name: string;
  description?: string;
  start_date?: string;
  end_date?: string;
  institute_name?: string;
  certificate_pdf?: string;
  hide_on_website?: boolean;
}

// Same shape as Certification ("same options as certifications").
export interface Course {
  id: number;
  name: string;
  description?: string;
  start_date?: string;
  end_date?: string;
  institute_name?: string;
  certificate_pdf?: string;
  hide_on_website?: boolean;
}

export interface Achievement {
  id: number;
  description: string;
  hide_on_website?: boolean;
}

export interface Experience {
  id: number;
  company_name: string;
  role: string;
  start_date?: string;
  end_date?: string;
  description?: string;
  skills?: string[];
  company_logo?: string;
  location?: string;
  hide_on_website?: boolean;
}

export interface Publication {
  id: number;
  paper_name: string;
  conference_name?: string;
  description?: string;
  published_date?: string;
  paper_pdf?: string;
  paper_link?: string;
  hide_on_website?: boolean;
}

export interface Category {
  id: number;
  name: string;
  user_id: number;
}

export interface Skill {
  id: number;
  name: string;
  category_id?: number;
  category?: Category;
  proficiency_level?: string;
  description?: string;
  hide_on_website?: boolean;
}

export interface Education {
  id: number;
  university_name: string;
  degree: string;
  from_date?: string;
  end_date?: string;
  location?: string;
  cgpa?: number;
  hide_on_website?: boolean;
}

export interface ProjectsBoardData {
  userProfile: UserProfile;
  projects: Project[];
  certifications: Certification[];
  courses: Course[];
  achievements: Achievement[];
  experiences: Experience[];
  publications: Publication[];
  skills: Skill[];
  categories: Category[];
  technologies: string[];
  education: Education[];
}

export interface Template {
  id: number
  name: string
  identifier: string
  description: string | null
  is_active: boolean
  is_premium: boolean
  is_default: boolean
  thumbnail: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface Color {
  id: number
  key: string
  name: string
  primary_color: string
  secondary_color: string
  background_color: string
  fourth_color?: string
  user_id?: number
  is_active: boolean
  is_default: boolean
  created_at: string
  updated_at: string
  deleted_at?: string
}
