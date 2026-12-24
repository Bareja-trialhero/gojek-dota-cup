import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://zhahwminquhywhdbzopi.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_0kvwkE_6O5y7dWlQHu9SAQ_C4ICiQJw';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
