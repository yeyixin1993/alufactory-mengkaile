// Ship the admin's standalone UI even when the public storefront is hosted separately.
import { cp, mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const target = resolve('alufactory-backend/admin/order-ui');
await mkdir(target, {recursive:true});
for (const file of ['assets','fonts','images','favicon.svg','licenses','order-pdf.html','index.html']) {
  if (file.endsWith('.html') && !(await readFile('dist/'+file,'utf8')).includes('src="./assets/')) {
    throw new Error('Order UI requires relative asset URLs in '+file);
  }
  await cp(resolve('dist',file),resolve(target,file),{recursive:true,force:true});
}
