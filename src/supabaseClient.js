import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://jgwubgzeyqrzjdkcpsov.supabase.co'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Impnd3ViZ3pleXFyempka2Nwc292Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5MDgzMTQsImV4cCI6MjExMzQ4NDMxNH0.9HogZyEJj084pGURj4ZcLEfVB3unl5B3S2Ra1SuKBt8'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)