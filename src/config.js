// Backend connection. The publishable key is public by design (it only identifies the project; Row Level Security
// and the edge function enforce access). Open the game with ?local=1 to use the offline localStorage prototype instead.
export const SUPABASE_URL = "https://wbckmsnsublqwnbbonnc.supabase.co";
export const SUPABASE_KEY = "sb_publishable_34BTPnJKSMEMnVgdXVfE1g_cenG9wGf";
export const API_BASE = `${SUPABASE_URL}/functions/v1/tred-api`;
