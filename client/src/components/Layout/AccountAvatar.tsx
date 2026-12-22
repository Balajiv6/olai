import { Avatar } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import type { Account } from './useAccount';

export function AccountAvatar({ account, size }: { account: Account; size: number }) {
  return (
    <Avatar size={size} src={account.photoUrl} className="pp-avatar" alt="">
      {account.photoUrl ? undefined : (account.initials || <UserOutlined />)}
    </Avatar>
  );
}
