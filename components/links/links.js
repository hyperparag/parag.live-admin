import axios from "axios";
import Cookies from "js-cookie";
import React, { useEffect, useState } from "react";
import Swal from "sweetalert2";
import style from "../../styles/moduleCss/adminDashboad.module.css";

// The three links shown in the bar under the site header. Each has a label
// (what visitors read) and a URL. Leave a slot empty to keep its current value.
const SLOTS = [1, 2, 3];

const initialState = {
  label1: "",
  url1: "",
  label2: "",
  url2: "",
  label3: "",
  url3: "",
  links: [],
};

const Links = () => {
  const [state, setState] = useState(initialState);
  const [reload, setReload] = useState(false);
  const [loading, setLoading] = useState(false);

  const usersStringfy = Cookies.get("token");

  const dispatch = (e) => {
    setState({ ...state, [e.type]: e.payload });
  };

  async function getUser() {
    try {
      const response = await axios.get(
        `https://paraglive-backend.vercel.app/api/links`,
      );
      setState((prev) => ({ ...prev, links: response.data.links }));
    } catch (error) {
      console.error(error);
    }
  }

  useEffect(() => {
    getUser();
  }, [reload]);

  const update = () => {
    const id = state.links?.[0]?._id;
    if (!id) {
      Swal.fire("No links record", "Nothing to update yet.", "error");
      return;
    }
    setLoading(true);
    Swal.fire({
      title: "Are you sure?",
      text: "The links under the site header will change right away.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, replace links",
    }).then((result) => {
      if (!result.isConfirmed) {
        setLoading(false);
        return;
      }
      const { links, ...body } = state;
      axios
        .patch(`https://paraglive-backend.vercel.app/api/links/${id}`, body, {
          headers: { authorization: `Bearer ${usersStringfy}` },
        })
        .then((response) => {
          setLoading(false);
          if (response.data.status == "success") {
            Swal.fire("Replaced!", "Your links are live now", "success");
            setState({ ...initialState, links: state.links });
          }
          setReload(!reload);
        })
        .catch(() => {
          setLoading(false);
          Swal.fire("Failed", "Could not update the links.", "error");
        });
    });
  };

  return (
    <div>
      <p className='text-red-600 font-bold  text-right  text-xs sm:text-sm'>
        If you do not want to change a link, keep its inputs blank. Use plain,
        family-friendly labels.
      </p>
      <div className='bg-white'>
        <div className='m-auto w-full sm:w-5/6'>
          {SLOTS.map((n) => (
            <div key={n} className='p-2 sm:px-24'>
              <h1 className='w-full sm:text-xl text-sm font-bold'>Link {n}</h1>
              <div className='flex flex-col sm:flex-row gap-2 py-2'>
                <input
                  type='text'
                  placeholder={`Label (now: ${state.links?.[0]?.[`label${n}`] || "empty"})`}
                  value={state[`label${n}`]}
                  onChange={(e) =>
                    dispatch({ type: `label${n}`, payload: e.target.value })
                  }
                  className={`${style.editableInputs} , bg-gray-50  input-bordered input-warning sm:w-1/3 w-full`}
                />
                <input
                  type='text'
                  placeholder={`URL (now: ${state.links?.[0]?.[`url${n}`] || "empty"})`}
                  value={state[`url${n}`]}
                  onChange={(e) =>
                    dispatch({ type: `url${n}`, payload: e.target.value })
                  }
                  className={`${style.editableInputs} , bg-gray-50  input-bordered input-warning sm:w-2/3 w-full`}
                />
              </div>
            </div>
          ))}
          <label className='flex flex-col sm:flex-row justify-between sm:justify-center p-2 sm:px-24'>
            <button
              onClick={() => update()}
              disabled={loading}
              className={style.updateButton}
            >
              Update
            </button>
          </label>
        </div>
      </div>
    </div>
  );
};

export default Links;
