import { supabaseAdmin } from "../lib/supabase";

type ProfileRow = {
	id: string;
	name: string;
	role: string;
	banned: boolean;
	avatar_url: string | null;
	created_at: string;
	updated_at: string;
};

export type Profile = {
	id: string;
	name: string;
	role: string;
	banned: boolean;
	avatarUrl: string | null;
	createdAt: string;
	updatedAt: string;
};

const mapProfile = (row: ProfileRow): Profile => ({
	id: row.id,
	name: row.name,
	role: row.role,
	banned: row.banned,
	avatarUrl: row.avatar_url,
	createdAt: new Date(row.created_at).toISOString(),
	updatedAt: new Date(row.updated_at).toISOString(),
});

export const upsertProfile = async (
	id: string,
	name: string,
): Promise<Profile> => {
	const now = new Date().toISOString();
	const { data, error } = await supabaseAdmin
		.from("profiles")
		.upsert({ id, name, updated_at: now }, { onConflict: "id" })
		.select("*")
		.single();

	if (error || !data) {
		throw new Error(error?.message ?? "Failed to upsert profile");
	}

	return mapProfile(data as ProfileRow);
};

export const getProfileById = async (id: string): Promise<Profile | null> => {
	const { data, error } = await supabaseAdmin
		.from("profiles")
		.select("*")
		.eq("id", id)
		.maybeSingle();

	if (error) {
		throw new Error(error.message);
	}

	return data ? mapProfile(data as ProfileRow) : null;
};

export const listProfiles = async (page: number, limit: number) => {
	const offset = (page - 1) * limit;
	const { data, error } = await supabaseAdmin
		.from("profiles")
		.select("*")
		.order("created_at", { ascending: false })
		.order("id")
		.range(offset, offset + limit);

	if (error) {
		throw new Error(error.message);
	}

	return {
		profiles: data.slice(0, limit).map(mapProfile),
		pagination: { page, limit, hasNext: data.length > limit },
	};
};

export const updateProfile = async (
	id: string,
	updates: { name?: string; avatarUrl?: string },
): Promise<Profile> => {
	const now = new Date().toISOString();
	const payload: Record<string, unknown> = { updated_at: now };
	if (updates.name !== undefined) payload.name = updates.name;
	if (updates.avatarUrl !== undefined) payload.avatar_url = updates.avatarUrl;

	const { data, error } = await supabaseAdmin
		.from("profiles")
		.update(payload)
		.eq("id", id)
		.select("*")
		.single();

	if (error || !data) {
		throw new Error(error?.message ?? "Failed to update profile");
	}

	return mapProfile(data as ProfileRow);
};

export const updateProfileRole = async (
	id: string,
	role: string,
): Promise<Profile> => {
	const now = new Date().toISOString();
	const { data, error } = await supabaseAdmin
		.from("profiles")
		.update({ role, updated_at: now })
		.eq("id", id)
		.select("*")
		.single();

	if (error || !data) {
		throw new Error(error?.message ?? "Failed to update role");
	}

	return mapProfile(data as ProfileRow);
};
