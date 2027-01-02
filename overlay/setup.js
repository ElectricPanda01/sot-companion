const $ = (id) => document.getElementById(id);
const button = document.querySelector("button");
/** Shows what went wrong, and asks for a code when one is needed. */
function tell(result) {
  $("error").textContent = result?.error ?? "";
  if (result?.signIn && $("lock").hidden) {
    $("lock").hidden = false;
    $("code").focus();
  }
}
setup.start().then(({ url, problem }) => {
  $("url").value = url;
  tell(problem);
});
document.querySelector("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  button.disabled = true;
  tell(null);
  tell(await setup.connect($("url").value, $("code").value));
  button.disabled = false;
});
