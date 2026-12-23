import { createClient } from "@supabase/supabase-js";
import { appConfig } from "../config";

const createSupabaseClient = (key: string) =>
	createClient(appConfig.supabaseUrl, key, {
		auth: {
			persistSession: false,
			autoRefreshToken: false,
		},
	});

export const createPublicClient = () =>
	createSupabaseClient(appConfig.supabasePublishableKey);

export const supabaseAdmin = createSupabaseClient(appConfig.supabaseSecretKey);
