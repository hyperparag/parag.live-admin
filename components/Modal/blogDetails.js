import { compressImage } from "../../utils/compressImage";
import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/router";
import axios from "axios";
import Cookies from "js-cookie";
import Swal from "sweetalert2";
import { FaPencilAlt } from "react-icons/fa";
import { DatePicker } from "antd";
import style from "../../styles/moduleCss/blogModal.module.css";

const ReactQuill = dynamic(() => import("react-quill"), { ssr: false });
import "react-quill/dist/quill.snow.css";

// ================== Quill Editor Configuration ==================
const modules = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ["bold", "italic", "underline"],
    [{ color: [] }],
    [{ list: "ordered" }, { list: "bullet" }],
    ["link"],
    ["clean"],
  ],
};

const formats = [
  "header",
  "bold",
  "italic",
  "underline",
  "color",
  "list",
  "bullet",
  "link",
];

// ================== Initial State ==================
const initialState = {
  country: [],
  title: "",
  writer: "",
  category: "",
  desc: "",
  image: "",
  altText: "",
  limit: "",
  metaDesc: "",
  permalink: "",
  metaKey: "",
};

// ================== Component ==================
const BlogDetails = ({ blog, setReload, reload, blogLoading }) => {
  const router = useRouter();
  const editorRef = useRef(null);
  const [state, setState] = useState(initialState);
  const [update, setUpdate] = useState(false);
  const [imagLoading, setImagLoading] = useState(false);
  const [image, setImage] = useState();
  const [file, setFile] = useState();
  const [dummyimgs, setDummyimgs] = useState([{ img: blog?.image }]);
  const token = Cookies.get("token");

  const localDate = new Date(blog?.updatedAt);
  const time = localDate?.toLocaleTimeString();
  const date = localDate?.toLocaleDateString();

  // ================== Helpers ==================
  const dispatch = (e) => setState({ ...state, [e.type]: e.payload });

  const log = () => {
    if (editorRef.current) {
      setState({ ...state, desc: editorRef.current.getContent() });
    }
  };

  // ================== Effects ==================
  useEffect(() => {
    fetch("/category.json")
      .then((res) => res.json())
      .then((data) => setState((prev) => ({ ...prev, country: data })));
  }, []);

  useEffect(() => {
    if (blog?.image) setDummyimgs([{ img: blog.image }]);
  }, [blog?.image]);

  // ================== Image Handler ==================
  const handleImgChange = (e, i) => {
    e.preventDefault();
    const file = e.target.files[0];
    if (!file) return;

    // Oversized images are compressed to 50KB when uploaded.
    setState({ ...state, limit: "" });
    // Keep the chosen file itself. It used to be captured by an onBlur handler
    // on the input, which does not reliably fire before Update is clicked, so a
    // replaced image was often never uploaded.
    setImage(file);

    const reader = new FileReader();
    reader.onload = () => {
      const newImgs = [...dummyimgs];
      newImgs[i].img = reader.result;
      setDummyimgs(newImgs);
      setFile(file);
    };
    reader.readAsDataURL(file);
  };

  // ================== Delete Blog ==================
  const deleteBlog = (id) => {
    Swal.fire({
      title: "Are you sure?",
      text: "This action cannot be undone!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, delete it!",
    }).then((result) => {
      if (result.isConfirmed) {
        axios
          .delete(`  https://paraglive-backend.vercel.app/api/blogs/${id}`, {
            headers: { authorization: `Bearer ${token}` },
          })
          .then((response) => {
            if (response.data.status === "success") {
              Swal.fire("Deleted!", "Your blog has been deleted.", "success");
              setReload(!reload);
            }
          });
      }
    });
  };

  // ================== Update Blog ==================
  const handleUpdate = async () => {
    setImagLoading(true);
    const data = { ...state };

    try {
      // Upload image if selected
      if (image) {
        const formData = new FormData();
        formData.append("images", (await compressImage(image)).file);

        // This used /api/files/files, the dead AWS S3 route whose credentials
        // are commented out in the backend env, so replacing a blog image
        // silently did nothing.
        const uploadRes = await fetch(
          "  https://paraglive-backend.vercel.app/api/files2/files",
          {
            method: "POST",
            body: formData,
            headers: { authorization: `Bearer ${token}` },
          },
        );

        if (!uploadRes.ok) throw new Error("upload failed");
        const result = await uploadRes.json();
        const uploaded = Array.isArray(result)
          ? { url: result[0] }
          : (result.files || [])[0] || { url: (result.urls || [])[0] };
        data.image = uploaded?.url ?? "";
      } else {
        // Empty means "keep the current image" on the server.
        data.image = "";
      }
      delete data.country;

      // Send update request
      const res = await axios.patch(
        `  https://paraglive-backend.vercel.app/api/blogs/${blog?._id}`,
        data,
        {
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
          },
        },
      );

      if (res.data.status === "success") {
        Swal.fire({
          position: "top-center",
          icon: "success",
          title: "Your changes have been saved",
          showConfirmButton: false,
          timer: 1500,
        });
        setReload(!reload);
        setUpdate(false);
        setState((prev) => ({ ...initialState, country: prev.country }));
        setImage(undefined);
        document.getElementById("my-modal-15").checked = false;
      }
    } catch (error) {
      console.error(error);
      Swal.fire("Failed", "The blog could not be updated.", "error");
    } finally {
      setImagLoading(false);
    }
  };

  // ================== Repost ==================
  const repostBlog = (id) => {
    Swal.fire({
      title: "Repost this blog?",
      text: "It will move to the top of the blog list.",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Yes, repost",
    }).then((result) => {
      if (!result.isConfirmed) return;
      axios
        .post(
          `  https://paraglive-backend.vercel.app/api/blogs/repost/${id}`,
          {},
          { headers: { authorization: `Bearer ${token}` } },
        )
        .then((response) => {
          if (response.data.status === "success") {
            Swal.fire("Reposted!", "The blog is back on top.", "success");
            setReload(!reload);
          }
        })
        .catch(() =>
          Swal.fire("Failed", "Could not repost the blog.", "error"),
        );
    });
  };

  // ================== Render ==================
  return (
    <div>
      <input type='checkbox' id='my-modal-15' className='modal-toggle' />
      <div className='modal'>
        <div className='modal-box w-11/12 max-w-5xl h-4/5 max-h-screen bg-white overflow-y-auto'>
          {blogLoading ? (
            "Loading..."
          ) : update ? (
            <div>
              <h1 className='text-red-600 text-lg sm:text-2xl flex items-center'>
                Update Blog <FaPencilAlt className='ml-2 text-red-600' />
              </h1>

              {/* ========== Image Upload ========== */}
              <div className={style.imageContainer}>
                <div className={style.inputs}>
                  {dummyimgs.map((res, i) => (
                    <li key={i}>
                      <div className={style.inputBox}>
                        <input
                          className={style.upload}
                          type='file'
                          onChange={(e) => handleImgChange(e, i)}
                                        />
                        <img alt='' src={res.img} className={style.image} />
                      </div>
                      {state.limit && (
                        <p className='text-red-600 flex'>{state.limit}</p>
                      )}
                    </li>
                  ))}
                </div>
              </div>

              {/* ========== Input Fields ========== */}
              <div className='space-y-5 mt-5'>
                <label className='text-black font-bold'>
                  Blog Title:
                  <input
                    type='text'
                    defaultValue={blog?.title}
                    placeholder='Blog Title'
                    className='input input-bordered w-full bg-white border'
                    onChange={(e) =>
                      dispatch({ type: "title", payload: e.target.value })
                    }
                  />
                </label>

                <label className='text-black font-bold'>
                  Permalink:
                  <input
                    type='text'
                    defaultValue={blog?.permalink}
                    placeholder='Permalink'
                    className='input input-bordered w-full bg-white border'
                    onChange={(e) =>
                      dispatch({ type: "permalink", payload: e.target.value })
                    }
                  />
                </label>

                <label className='text-black font-bold'>
                  Meta Description:
                  <input
                    type='text'
                    defaultValue={blog?.metaDesc}
                    placeholder='Meta Description'
                    className='input input-bordered w-full bg-white border'
                    onChange={(e) =>
                      dispatch({ type: "metaDesc", payload: e.target.value })
                    }
                  />
                </label>

                <label className='text-black font-bold'>
                  Meta Keyword:
                  <input
                    type='text'
                    defaultValue={blog?.metaKey}
                    placeholder='Keyword'
                    className='input input-bordered w-full bg-white border'
                    onChange={(e) =>
                      dispatch({ type: "metaKey", payload: e.target.value })
                    }
                  />
                </label>

                <label className='text-black font-bold'>
                  Image Alt Text:
                  <input
                    type='text'
                    defaultValue={blog?.altText}
                    maxLength={150}
                    placeholder='Describe the cover image (for accessibility and SEO)'
                    className='input input-bordered w-full bg-white border'
                    onChange={(e) =>
                      dispatch({ type: "altText", payload: e.target.value })
                    }
                  />
                </label>

                <div className='text-black font-bold'>
                  <p>Schedule Post:</p>
                  <DatePicker
                    showTime={{ format: "HH:mm" }}
                    format='YYYY-MM-DD HH:mm'
                    placeholder='Pick a date and time (leave empty to keep as is)'
                    disabledDate={(current) =>
                      current && current.endOf("day").valueOf() < Date.now()
                    }
                    onChange={(value) =>
                      setState((prev) => ({
                        ...prev,
                        publishAt: value ? value.toISOString() : "",
                      }))
                    }
                  />
                  {blog?.publishAt &&
                    new Date(blog.publishAt).getTime() > Date.now() && (
                      <p className='text-xs font-normal'>
                        Currently scheduled for{" "}
                        {new Date(blog.publishAt).toLocaleString()}.
                      </p>
                    )}
                </div>

                <label className='text-black font-bold'>
                  Category:
                  <select
                    className='p-3 bg-white border w-full rounded'
                    defaultValue={blog?.category}
                    onChange={(e) =>
                      dispatch({ type: "category", payload: e.target.value })
                    }
                  >
                    <option>--Select Category--</option>
                    {state.country?.map((a) => (
                      <option key={a.name} value={a.name}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>

                <ReactQuill
                  theme='snow'
                  defaultValue={blog?.desc}
                  modules={modules}
                  formats={formats}
                  className='h-[200px] text-black mb-16'
                  onChange={(value) =>
                    dispatch({ type: "desc", payload: value })
                  }
                />
              </div>

              {/* ========== Buttons ========== */}
              <div className='flex items-center mt-16'>
                {imagLoading ? (
                  <button className={style.editButton}>
                    <img width={40} src='/upload.gif' />
                  </button>
                ) : (
                  <>
                    {state.limit ? (
                      <button className={style.editButton} disabled>
                        Update
                      </button>
                    ) : (
                      <label
                        htmlFor='my-modal-15'
                        className={style.editButton}
                        onClick={handleUpdate}
                      >
                        Update
                      </label>
                    )}
                  </>
                )}

                <label
                  htmlFor='my-modal-15'
                  className='bg-blue-700 px-3 py-1 ml-5 text-white cursor-pointer font-bold rounded'
                  onClick={() => setUpdate(false)}
                >
                  Cancel
                </label>
              </div>
            </div>
          ) : (
            // ================== View Mode ==================
            <div>
              {blog?.image && blog.image !== "avater" && (
                <img
                  className={style.image}
                  src={blog.image}
                  alt={blog?.altText || blog?.title}
                />
              )}
              <h1 className='text-black font-bold text-lg sm:text-2xl mt-3'>
                Title: {blog?.title}
                <span className='text-sm font-normal'>
                  {" "}
                  (By{" "}
                  <span className='text-green-400 font-bold'>
                    {blog?.writer}
                  </span>{" "}
                  - {time}, {date})
                </span>
              </h1>

              <div className='mt-5 text-black space-y-3'>
                <p>
                  <b>Meta Description:</b> {blog?.metaDesc}
                </p>
                <p>
                  <b>Meta Keyword:</b> {blog?.metaKey}
                </p>
                {blog?.altText && (
                  <p>
                    <b>Alt Text:</b> {blog.altText}
                  </p>
                )}
                {blog?.publishAt &&
                  new Date(blog.publishAt).getTime() > Date.now() && (
                    <p className='text-amber-600'>
                      <b>Scheduled for:</b>{" "}
                      {new Date(blog.publishAt).toLocaleString()}
                    </p>
                  )}
                <p>
                  <b>Category:</b>{" "}
                  <span className={style.category}>{blog?.category}</span>
                </p>
                <div
                  className='mb-5 text-black'
                  dangerouslySetInnerHTML={{ __html: blog?.desc }}
                />
              </div>

              <div className='flex mt-5'>
                <label
                  htmlFor='my-modal-15'
                  className='bg-blue-700 px-3 py-1 mr-5 text-white cursor-pointer font-bold rounded'
                >
                  Cancel
                </label>

                <button onClick={() => deleteBlog(blog?._id)}>
                  <label
                    htmlFor='my-modal-15'
                    className='bg-red-600 px-3 py-2 text-white cursor-pointer font-bold rounded'
                  >
                    Delete
                  </label>
                </button>

                <button>
                  <label
                    htmlFor='my-modal-15'
                    className='bg-green-600 px-3 py-2 text-white cursor-pointer ml-3 font-bold rounded'
                    onClick={() => setUpdate(true)}
                  >
                    Update
                  </label>
                </button>

                <button onClick={() => repostBlog(blog?._id)}>
                  <label
                    htmlFor='my-modal-15'
                    className='bg-blue-700 px-3 py-2 text-white cursor-pointer ml-3 font-bold rounded'
                  >
                    Repost
                  </label>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default BlogDetails;
