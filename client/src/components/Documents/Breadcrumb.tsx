import { HomeOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { folderPath, type DocIndex } from '../../utils/docVault/docIndex';

/** Root > Folder > Subfolder; every part but the last is a button. */
export default function Breadcrumb({ index, folderId, onGo, testId = 'dv-crumbs' }: {
  index: DocIndex;
  folderId: string | null;
  onGo: (id: string | null) => void;
  testId?: string;
}) {
  const { t } = useTranslation();
  const chain = folderPath(index, folderId);
  const parts: { id: string | null; name: string }[] = [{ id: null, name: t('documents.root') }, ...chain.map((f) => ({ id: f.id, name: f.name }))];
  return (
    <nav className="dv-crumbs" aria-label={t('documents.breadcrumb')} data-testid={testId}>
      <ol>
        {parts.map((p, i) => {
          const last = i === parts.length - 1;
          return (
            <li key={p.id ?? 'root'}>
              {last
                ? <span aria-current="location" className="dv-crumbs__here">{i === 0 && <HomeOutlined aria-hidden="true" />} {p.name}</span>
                : <button type="button" className="dv-crumbs__btn" onClick={() => onGo(p.id)}>{i === 0 && <HomeOutlined aria-hidden="true" />} {p.name}</button>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
