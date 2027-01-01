import {salaryMateCsp} from './security-policy.mjs';

// Only the hosted tools request this resource. Existing and portable releases
// keep their own policies. Never grant script access to the metadata origin.
export const versionUrl='https://raw.githubusercontent.com/sparcgx/SalaryMate/stable/v4.2.0-web/versions.json';

export function hostedToolsPolicy({scriptHashes,marketOrigin}) {
  const policy=salaryMateCsp({scriptHashes,marketOrigin,webV76:true});
  const directives=policy.split('; ');
  const index=directives.findIndex(rule=>rule.startsWith('connect-src '));
  if(index<0)throw Error('Missing connection policy');
  directives[index]+=' '+versionUrl;
  return directives.join('; ');
}
