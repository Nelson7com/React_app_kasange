// Kokotoa grade kutoka kwenye alama (badilisha vipimo hapa kulingana na shule)
export const gradeOf = (m) => (m >= 75 ? "A" : m >= 65 ? "B" : m >= 45 ? "C" : m >= 30 ? "D" : "F");

export const passwordError = (password) => {
  if (password.length < 8) return "Password iwe na herufi angalau 8";
  if (new TextEncoder().encode(password).length > 72)
    return "Password haiwezi kuzidi bytes 72";
  if (!/[A-Z]/.test(password))
    return "Password lazima iwe na herufi kubwa";
  if (!/[0-9]/.test(password))
    return "Password lazima iwe na namba";
  return "";
};
