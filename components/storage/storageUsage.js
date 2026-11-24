import axios from "axios";
import Cookies from "js-cookie";
import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Progress,
  Switch,
  Tag,
  message,
} from "antd";

/**
 * Storage page: how full the image storage is, and (super admin) adding more
 * Cloudflare R2 storage. Data comes from /api/storage.
 *
 * The secret access key is sent once when a storage is added; the server saves
 * it encrypted and never sends it back, so it cannot be seen here afterwards.
 */

const API = "https://paraglive-backend.vercel.app/api/storage";
const auth = () => ({ headers: { authorization: `Bearer ${Cookies.get("token")}` } });

const UNITS = ["B", "KB", "MB", "GB", "TB"];

const formatBytes = (bytes) => {
  let value = Number(bytes) || 0;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(unit === 0 ? 0 : 2)} ${UNITS[unit]}`;
};

// Green while there is room, then amber, then red, matching the 90% clean-up line.
const colorFor = (percent) =>
  percent >= 90 ? "#dc2626" : percent >= 75 ? "#d97706" : "#16a34a";

const percentOf = (used, quota) =>
  quota > 0 ? Math.min(100, Math.round((used / quota) * 1000) / 10) : 0;

const MODE_NOTE = {
  pool: "Several storages are used as one. New photos go to the first one that is on and has room.",
  r2: "One R2 bucket is in use. The free plan is 10 GB per Cloudflare account, shared by all its buckets. Add another Cloudflare account below when this fills up.",
  imagekit: "Photos are stored in ImageKit. Its usage is not shown here.",
};

const SOURCE_LABEL = {
  server: "Main (server settings)",
  env: "Server settings",
  admin: "Added here",
};

const errorText = (e, fallback) => e?.response?.data?.message || fallback;

const StorageUsage = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(""); // name of the row being changed
  const [form] = Form.useForm();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await axios.get(API, auth());
      setData(response.data);
    } catch (e) {
      setError(errorText(e, "Could not load the storage usage."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addStorage = async (values) => {
    setSaving(true);
    try {
      const response = await axios.post(`${API}/providers`, values, auth());
      const counted = response.data?.counted;
      message.success(
        counted && counted.files > 0
          ? `Storage added. It already holds ${counted.files} files.`
          : "Storage added. New photos can now go there.",
      );
      form.resetFields();
      setAdding(false);
      await load();
    } catch (e) {
      message.error(errorText(e, "Could not add this storage."));
    } finally {
      setSaving(false);
    }
  };

  const run = async (name, action, okText) => {
    setBusy(name);
    try {
      const response = await action();
      if (response?.data?.partial) {
        message.warning(
          "This storage is too big to count here. Run scripts/syncStorageUsage.js on the server.",
        );
      } else if (okText) {
        message.success(okText);
      }
      await load();
    } catch (e) {
      message.error(errorText(e, "That did not work."));
    } finally {
      setBusy("");
    }
  };

  const recount = (row) =>
    run(row.name, () => axios.post(`${API}/recount/${row.name}`, {}, auth()), "Counted.");
  const toggle = (row, enabled) =>
    run(
      row.name,
      () => axios.patch(`${API}/providers/${row.id}`, { enabled }, auth()),
      enabled ? "Switched on." : "Switched off. Its photos keep working.",
    );
  const remove = (row) =>
    run(row.name, () => axios.delete(`${API}/providers/${row.id}`, auth()), "Removed.");

  const total = data ? percentOf(data.used, data.quota) : 0;
  const anyPartial = Boolean(data?.rows?.some((r) => r.partial));
  const manage = Boolean(data?.canManage);

  return (
    <div className='max-w-3xl'>
      <div className='flex items-center justify-between mb-4 gap-3'>
        <p className='text-gray-600 text-sm'>{data ? MODE_NOTE[data.mode] : ""}</p>
        <Button onClick={load} loading={loading}>
          Refresh
        </Button>
      </div>

      {error && <Alert className='mb-4' type='error' showIcon message={error} />}

      {!data && loading && (
        <div>
          <img className='m-auto' width={120} src='/upload.gif' />
        </div>
      )}

      {data && data.quota > 0 && (
        <Card className='mb-4' title='Total (storages that are on)'>
          <div className='flex items-baseline justify-between mb-2'>
            <span className='text-2xl font-bold text-black'>{formatBytes(data.used)}</span>
            <span className='text-gray-500'>of {formatBytes(data.quota)}</span>
          </div>
          <Progress percent={total} strokeColor={colorFor(total)} format={(p) => `${p}%`} />
          {anyPartial && (
            <p className='text-xs text-amber-700 mt-2'>
              The bucket is very large, so only part of it was counted. The real total is higher.
            </p>
          )}
        </Card>
      )}

      {data?.rows?.map((row) => {
        const percent = row.quota ? percentOf(row.used, row.quota) : null;
        const isPool = data.mode === "pool";
        const isAdmin = row.source === "admin";
        return (
          <Card
            key={row.name}
            className='mb-3'
            size='small'
            title={
              <span>
                {row.name}{" "}
                {isPool && (
                  <Tag color={isAdmin ? "blue" : "default"}>{SOURCE_LABEL[row.source]}</Tag>
                )}
                {isPool && !row.enabled && <Tag color='orange'>Off</Tag>}
              </span>
            }
            extra={
              isPool && manage ? (
                <div className='flex items-center gap-2'>
                  {!row.broken && (
                    <Button
                      size='small'
                      loading={busy === row.name}
                      onClick={() => recount(row)}
                    >
                      Recount
                    </Button>
                  )}
                  {isAdmin && !row.broken && (
                    <Switch
                      size='small'
                      checked={row.enabled}
                      disabled={busy === row.name}
                      onChange={(on) => toggle(row, on)}
                    />
                  )}
                  {isAdmin && (
                    <Popconfirm
                      title='Remove this storage?'
                      description='Only possible while it holds no photos.'
                      okText='Remove'
                      onConfirm={() => remove(row)}
                    >
                      <Button size='small' danger disabled={busy === row.name}>
                        Remove
                      </Button>
                    </Popconfirm>
                  )}
                </div>
              ) : null
            }
          >
            {row.broken ? (
              <Alert
                type='error'
                showIcon
                message='The saved key cannot be read (the server encryption key was changed). Remove this storage and add it again.'
              />
            ) : (
              <>
                <div className='flex items-baseline justify-between'>
                  <span className='font-semibold text-black'>
                    {formatBytes(row.used)}
                    {row.quota ? (
                      <span className='text-gray-500 font-normal'> of {formatBytes(row.quota)}</span>
                    ) : null}
                  </span>
                  <span className='text-gray-500 text-sm'>
                    {row.files.toLocaleString()} files{row.partial ? "+" : ""}
                  </span>
                </div>
                {percent !== null && (
                  <Progress percent={percent} strokeColor={colorFor(percent)} size='small' />
                )}
                {isPool && (
                  <p className='text-xs text-gray-500 mt-1'>
                    Bucket {row.bucket} · {row.publicHost}
                    {row.keyHint ? ` · key ${row.keyHint}` : ""}
                  </p>
                )}
                {isPool && !row.counted && (
                  <p className='text-xs text-amber-700 mt-1'>
                    Not counted yet, so the size above is 0. Press Recount once to count the
                    photos already stored here.
                  </p>
                )}
              </>
            )}
          </Card>
        );
      })}

      {data && data.mode !== "imagekit" && (
        <Alert
          className='mt-4'
          type={data.autoDelete ? "warning" : "info"}
          showIcon
          message={
            data.autoDelete
              ? "When all storages are nearly full (over 90%), the oldest ads and their photos are deleted automatically, once a day. Boosted ads and blog posts are never deleted."
              : "Nothing is deleted automatically. When the storage is full, new photo uploads fail until space is freed or more storage is added. Adding a second storage below turns on automatic deletion of the oldest ads when all are full."
          }
        />
      )}

      {data && manage && (
        <Card className='mt-6' title='Add Cloudflare R2 storage'>
          {!adding ? (
            <Button type='primary' onClick={() => setAdding(true)}>
              + Add storage
            </Button>
          ) : (
            <Form form={form} layout='vertical' onFinish={addStorage} requiredMark={false}>
              <p className='text-xs text-gray-500 mb-3'>
                In Cloudflare: R2 → create a bucket → turn on its public access (r2.dev address or
                your own domain) → R2 → Manage API tokens → create a token with{" "}
                <b>Object Read &amp; Write</b> for that bucket. Another free 10 GB needs a
                different Cloudflare account; a second bucket in the same account shares the same
                10 GB. The keys are checked with Cloudflare before saving, and are stored
                encrypted. They cannot be viewed again.
              </p>
              <Form.Item label='Name' name='name' rules={[{ required: true }]} extra='Any short name, for example r2-two'>
                <Input placeholder='r2-two' maxLength={30} />
              </Form.Item>
              <Form.Item label='Account ID' name='accountId' rules={[{ required: true }]}>
                <Input placeholder='32 characters, from the Cloudflare dashboard' maxLength={32} />
              </Form.Item>
              <Form.Item label='Bucket name' name='bucket' rules={[{ required: true }]}>
                <Input placeholder='my-bucket' maxLength={63} />
              </Form.Item>
              <Form.Item label='Access Key ID' name='accessKeyId' rules={[{ required: true }]}>
                <Input autoComplete='off' />
              </Form.Item>
              <Form.Item label='Secret Access Key' name='secretAccessKey' rules={[{ required: true }]}>
                <Input.Password autoComplete='new-password' />
              </Form.Item>
              <Form.Item
                label='Public URL'
                name='publicUrl'
                rules={[{ required: true }]}
                extra="The bucket's public address, for example https://pub-xxxx.r2.dev or https://img2.parag.live"
              >
                <Input placeholder='https://...' />
              </Form.Item>
              <Form.Item label='Size limit (GB)' name='quotaGB' initialValue={10}>
                <InputNumber min={0.1} max={10000} />
              </Form.Item>
              <div className='flex gap-2'>
                <Button type='primary' htmlType='submit' loading={saving}>
                  Check and save
                </Button>
                <Button onClick={() => setAdding(false)} disabled={saving}>
                  Cancel
                </Button>
              </div>
            </Form>
          )}
        </Card>
      )}
    </div>
  );
};

export default StorageUsage;
