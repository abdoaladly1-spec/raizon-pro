import os
import shutil
import zipfile

src = 'website/dist'
target = 'web_app'

if os.path.exists(target):
    shutil.rmtree(target)
shutil.copytree(src, target)
print(f'Updated {target} from {src}')

def make_zip(source_dir, output_zip):
    with zipfile.ZipFile(output_zip, 'w', zipfile.ZIP_DEFLATED) as zipf:
        for root, dirs, files in os.walk(source_dir):
            for file in files:
                abs_path = os.path.join(root, file)
                rel_path = os.path.relpath(abs_path, source_dir)
                zipf.write(abs_path, rel_path)
    print(f'Created {output_zip} ({os.path.getsize(output_zip)} bytes)')

make_zip('web_app', 'web_app.zip')
if os.path.exists('android_app'):
    shutil.copyfile('web_app.zip', 'android_app/web_app.zip')
    print('Copied to android_app/web_app.zip')

print('ALL_SYNC_DONE')
