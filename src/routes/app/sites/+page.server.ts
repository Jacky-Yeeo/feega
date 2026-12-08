import { redirect } from '@sveltejs/kit';
import { STUDIOS_PATH } from '$lib/app/nav';

const PERMANENT_REDIRECT = 308;

export const load = () => {
  throw redirect(PERMANENT_REDIRECT, STUDIOS_PATH);
};
