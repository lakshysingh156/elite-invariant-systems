REVOKE ALL ON FUNCTION public.claim_api_processing(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.release_api_processing(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_api_processing(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.release_api_processing(uuid) TO authenticated, service_role;