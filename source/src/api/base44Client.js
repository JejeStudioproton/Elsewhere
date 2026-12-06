// Compatibility import retained so existing UI modules can migrate incrementally.
// All entity CRUD now goes through Supabase; no Base44 SDK is initialized.
export { base44 } from "@/api/supabaseCompat";
