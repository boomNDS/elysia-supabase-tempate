import { createClient } from "@supabase/supabase-js";
import { appConfig } from "../config";
import { timedFetch } from "./timed-fetch";

const createSupabaseClient = (key: string) =>
	createClient(appConfig.supabaseUrl, key, {
		global: { fetch: timedFetch(appConfig.externalTimeoutMs) },
		auth: {
			persistSession: false,
			autoRefreshToken: false,
		},
	});

export const createPublicClient = () =>
	createSupabaseClient(appConfig.supabasePublishableKey);

export const supabaseAdmin = createSupabaseClient(appConfig.supabaseSecretKey);
